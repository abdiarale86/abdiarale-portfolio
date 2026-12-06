/* abdiarale.com — home page: console story + deployment pipeline simulation */
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const narrow = matchMedia('(max-width: 960px)');

  /* =====================================================================
     1. Three consoles: Terraform → AWS CLI → kubectl / Argo CD
     ===================================================================== */
  const wrap = document.querySelector('[data-consoles]');
  if (wrap) {
    const consoles = [...wrap.querySelectorAll('.console')];
    const bodies = consoles.map(c => c.querySelector('.console-body'));
    const states = consoles.map(c => c.querySelector('[data-state]'));
    const foot = document.querySelector('[data-console-foot]');
    const stepEl = foot.querySelector('.console-step');
    const caption = foot.querySelector('.console-caption');
    const bars = [...foot.querySelectorAll('.console-progress span')];
    const pauseBtn = foot.querySelector('[data-console-pause]');

    // [consoleIndex, state, caption, lines[[text, class]]]
    const STEPS = [
      [0, 'planning', 'Terraform works out what needs to be built.', [
        ['terraform plan -out=tfplan', 'cmd'],
        ['module.vpc: 3 public, 3 private subnets', 'dim'],
        ['module.eks: cluster + managed node group', 'dim'],
        ['Plan: 41 to add, 0 to change, 0 to destroy.', ''],
      ]],
      [0, 'applied', 'It builds a multi-AZ VPC and an EKS cluster.', [
        ['terraform apply tfplan', 'cmd'],
        ['module.vpc.aws_vpc.this: Created', 'dim'],
        ['module.eks.aws_eks_cluster.this: Created [9m12s]', 'dim'],
        ['Apply complete! Resources: 41 added.', 'ok'],
      ]],
      [1, 'connecting', 'The AWS CLI connects kubectl to the new cluster.', [
        ['aws eks update-kubeconfig --name boutique', 'cmd'],
        ['Added new context arn:aws:eks:ca-central-1:…', 'dim'],
        ['aws sts get-caller-identity --query Arn', 'cmd'],
        ['"arn:aws:iam::…:role/platform-admin"', 'ok'],
      ]],
      [1, 'ready', 'Images are scanned and pushed to ECR.', [
        ['trivy image boutique/frontend:1.4.2', 'cmd'],
        ['Total: 0 (CRITICAL: 0, HIGH: 0)', 'ok'],
        ['aws ecr describe-images --repository frontend', 'cmd'],
        ['imageTags: ["1.4.2"]  scanStatus: COMPLETE', 'ok'],
      ]],
      [2, 'syncing', 'Argo CD picks up the Helm release from Git.', [
        ['argocd app sync online-boutique', 'cmd'],
        ['Revision a3f9c1e  helm/online-boutique', 'dim'],
        ['Deployment frontend   OutOfSync → Syncing', ''],
        ['Deployment cartservice OutOfSync → Syncing', ''],
      ]],
      [2, 'rolling', 'Kubernetes rolls out new pods one at a time.', [
        ['kubectl rollout status deploy/frontend', 'cmd'],
        ['Waiting: 1 of 3 updated replicas available…', 'dim'],
        ['Waiting: 2 of 3 updated replicas available…', 'dim'],
        ['deployment "frontend" successfully rolled out', 'ok'],
      ]],
      [2, 'healthy', 'Three pods are running and the app is live.', [
        ['kubectl get pods -l app=frontend', 'cmd'],
        ['frontend-7d9f8-x2kq4   1/1   Running', 'ok'],
        ['frontend-7d9f8-m81zp   1/1   Running', 'ok'],
        ['frontend-7d9f8-q0c7d   1/1   Running', 'ok'],
      ]],
    ];

    let step = -1, timers = [], paused = reduced, loopTimer;
    const clear = () => { timers.forEach(clearTimeout); timers = []; };

    function show(i, instant) {
      clear();
      step = i;
      const [ci, state, text, lines] = STEPS[i];
      if (i === 0) bodies.forEach((b, k) => { b.innerHTML = ''; states[k].textContent = 'idle'; consoles[k].classList.remove('is-done'); });
      consoles.forEach((c, k) => {
        c.classList.toggle('is-active', k === ci);
        c.classList.toggle('is-done', k < ci || (k === ci && false));
        c.classList.toggle('is-shown', k === ci);
      });
      states[ci].textContent = state;
      stepEl.textContent = String(i + 1).padStart(2, '0') + ' / ' + String(STEPS.length).padStart(2, '0');
      caption.textContent = text;
      bars.forEach((b, k) => b.classList.toggle('on', k <= i));
      const body = bodies[ci];
      lines.forEach(([t, cls], k) => {
        const add = () => {
          body.querySelectorAll('.caret').forEach(n => n.classList.remove('caret'));
          const div = document.createElement('div');
          div.textContent = t;
          if (cls) div.className = cls;
          if (k === lines.length - 1) div.classList.add('caret');
          body.append(div);
          while (body.children.length > 8) body.firstElementChild.remove();
        };
        instant ? add() : timers.push(setTimeout(add, k * 420));
      });
      if (i === STEPS.length - 1) consoles.forEach(c => c.classList.add('is-done'));
    }

    function tick() {
      if (paused || document.hidden) return;
      show((step + 1) % STEPS.length);
    }

    if (reduced) {
      // Show the final state of every console without animation.
      STEPS.forEach((_, i) => show(i, true));
    } else {
      show(0);
      loopTimer = setInterval(tick, 3400);
    }

    pauseBtn.addEventListener('click', () => {
      paused = !paused;
      pauseBtn.setAttribute('aria-pressed', String(paused));
      pauseBtn.querySelector('span').textContent = paused ? 'Play' : 'Pause';
      if (!paused && !loopTimer) loopTimer = setInterval(tick, 3400);
    });
    if (reduced) { pauseBtn.querySelector('span').textContent = 'Play'; pauseBtn.setAttribute('aria-pressed', 'true'); }
  }

  /* =====================================================================
     2. Deployment pipeline simulation
     ===================================================================== */
  const sim = document.querySelector('[data-pipeline]');
  if (sim) {
    const stages = [...sim.querySelectorAll('.stage')];
    const log = sim.querySelector('.event-log');
    const tabs = [...sim.querySelectorAll('[data-scenario]')];
    const replay = sim.querySelector('[data-replay]');
    const rpsEl = sim.querySelector('[data-rps]');
    const latEl = sim.querySelector('[data-lat]');
    const podsEl = sim.querySelector('[data-pods]');
    const podCells = [...sim.querySelectorAll('.pods span')];
    const canvases = [...sim.querySelectorAll('canvas')];
    const series = canvases.map(() => Array.from({ length: 30 }, () => 0.4 + Math.random() * 0.2));
    let latBase = 120, rpsBase = 1500, readyPods = 12, pendingPods = 0;

    const SCENARIOS = {
      deploy: [
        [0, 'run', 'Commit a3f9c1e pushed to main', ''],
        [0, 'done', 'GitHub Actions workflow started', ''],
        [1, 'done', 'docker build — image 1.4.3 built (142 MB)', ''],
        [2, 'done', 'Unit tests passed (218/218)', 'ok'],
        [3, 'done', 'Trivy + SonarQube: no critical findings', 'ok'],
        [4, 'done', 'Image pushed to ECR: frontend:1.4.3', ''],
        [5, 'run', 'Argo CD syncing Helm release', 'warn', { pending: 4 }],
        [5, 'run', 'Rolling update: 8/12 pods on new version', '', { pending: 2 }],
        [5, 'done', 'All 12 replicas ready — sync healthy', 'ok', { pending: 0 }],
      ],
      blocked: [
        [0, 'done', 'Commit 7be20d4 pushed to feature/cart', ''],
        [1, 'done', 'docker build — image 1.5.0-rc1 built', ''],
        [2, 'done', 'Unit tests passed (221/221)', 'ok'],
        [3, 'fail', 'Trivy: CVE-2026-1843 (CRITICAL) in openssl', 'bad'],
        [3, 'fail', 'Pipeline stopped — image never reaches ECR', 'bad'],
        [3, 'fail', 'Production untouched: 12/12 pods on 1.4.3', 'ok'],
      ],
      rollback: [
        [0, 'done', 'Commit c51e0aa merged to main', ''],
        [4, 'done', 'Build, test, scan passed → ECR', 'ok'],
        [5, 'run', 'Argo CD syncing release 1.4.4', 'warn', { pending: 3 }],
        [5, 'fail', 'Readiness probe failing: 3 pods CrashLoopBackOff', 'bad', { latency: 340 }],
        [5, 'run', 'git revert c51e0aa → Argo CD resyncs 1.4.3', 'warn', { pending: 1, latency: 180 }],
        [5, 'done', 'Rollback complete — 12/12 ready, p95 back to normal', 'ok', { pending: 0, latency: 120 }],
      ],
    };

    let scenario = 'deploy', idx = 0, timer;
    const time = () => new Date().toLocaleTimeString('en-GB');

    function reset() {
      stages.forEach(s => s.classList.remove('done', 'run', 'fail'));
      log.innerHTML = '';
      readyPods = 12; pendingPods = 0; latBase = 120;
      idx = 0;
      paintPods();
    }

    function apply([si, state, msg, cls, extra = {}]) {
      stages.forEach((s, k) => {
        if (k < si && !s.classList.contains('fail')) { s.classList.remove('run'); s.classList.add('done'); }
      });
      const s = stages[si];
      s.classList.remove('done', 'run', 'fail');
      s.classList.add(state);
      if ('pending' in extra) pendingPods = extra.pending;
      if ('latency' in extra) latBase = extra.latency;
      const row = document.createElement('div');
      const t = document.createElement('time'); t.textContent = time();
      const m = document.createElement('span'); m.textContent = msg; if (cls) m.className = cls;
      row.append(t, m);
      log.append(row);
      while (log.children.length > 8) log.firstElementChild.remove();
      paintPods();
    }

    function paintPods() {
      podCells.forEach((c, k) => {
        c.className = k < 12 - pendingPods ? '' : 'pending';
      });
      podsEl.textContent = (12 - pendingPods) + '/12';
    }

    function run() {
      clearInterval(timer);
      reset();
      const steps = SCENARIOS[scenario];
      if (reduced) { steps.forEach(apply); return; }
      apply(steps[idx++]);
      timer = setInterval(() => {
        if (document.hidden) return;
        if (idx >= steps.length) { clearInterval(timer); return; }
        apply(steps[idx++]);
      }, 1400);
    }

    tabs.forEach(tab => tab.addEventListener('click', () => {
      tabs.forEach(t => t.setAttribute('aria-selected', String(t === tab)));
      scenario = tab.dataset.scenario;
      run();
    }));
    replay.addEventListener('click', run);

    // Sparklines
    function draw() {
      const css = getComputedStyle(document.documentElement);
      const color = css.getPropertyValue('--signal').trim() || '#76d6c0';
      const warn = css.getPropertyValue('--accent').trim() || '#ea9239';
      canvases.forEach((cv, i) => {
        const s = series[i];
        const target = i === 1 ? latBase / 400 : 0.5;
        s.push(Math.max(0.05, Math.min(0.95, s.at(-1) + (target - s.at(-1)) * 0.3 + (Math.random() - 0.5) * 0.12)));
        s.shift();
        const dpr = devicePixelRatio || 1;
        const w = cv.clientWidth, h = cv.clientHeight;
        if (!w) return;
        cv.width = w * dpr; cv.height = h * dpr;
        const ctx = cv.getContext('2d');
        ctx.scale(dpr, dpr);
        ctx.beginPath();
        s.forEach((v, k) => { const x = (k / (s.length - 1)) * w, y = h - v * h; k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
        ctx.strokeStyle = i === 1 && latBase > 200 ? warn : color;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      });
      rpsEl.textContent = Math.round(rpsBase + series[0].at(-1) * 120).toLocaleString('en-US');
      latEl.textContent = Math.round(latBase - 10 + series[1].at(-1) * 20) + ' ms';
    }
    draw();
    if (!reduced) setInterval(() => { if (!document.hidden) draw(); }, 900);

    // Start when the simulation scrolls into view.
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { run(); io.disconnect(); } }, { threshold: 0.3 });
      io.observe(sim);
    } else run();
  }
})();

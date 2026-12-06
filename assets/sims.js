/* abdiarale.com — interactive simulations: system design + Kubernetes lab */
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const narrow = matchMedia('(max-width: 960px)');

  /* =====================================================================
     1. System design: what happens when things change?
     ===================================================================== */
  const sd = document.querySelector('[data-sd]');
  if (sd) {
    const stage = sd.querySelector('.sd-stage');
    const svg = sd.querySelector('.sd-wires');
    const nodes = Object.fromEntries([...sd.querySelectorAll('[data-node]')].map(n => [n.dataset.node, n]));
    const inst = [...sd.querySelectorAll('.sd-instance')];
    const tabs = [...sd.querySelectorAll('[data-scenario]')];
    const textEl = sd.querySelector('[data-sd-text]');
    const whyEl = sd.querySelector('[data-sd-why]');
    const dotsEl = sd.querySelector('.sd-dots');
    const mRps = sd.querySelector('[data-m="rps"]');
    const mP95 = sd.querySelector('[data-m="p95"]');
    const mCpu = sd.querySelector('[data-m="cpu"]');
    const mErr = sd.querySelector('[data-m="err"]');
    const nextBtn = sd.querySelector('[data-sd-next]');
    const restartBtn = sd.querySelector('[data-sd-restart]');

    // Wires between nodes (by key). Paths are rebuilt on resize from real element positions.
    const WIRES = [['users', 'cdn'], ['users', 'lb'], ['lb', 'tier'], ['tier', 'cache'], ['tier', 'dbP'], ['dbP', 'dbS']];
    const paths = {};
    WIRES.forEach(([a, b]) => {
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      svg.append(p);
      paths[a + '-' + b] = p;
    });
    function center(el) {
      const r = el.getBoundingClientRect(), s = stage.getBoundingClientRect();
      return [r.left - s.left + r.width / 2, r.top - s.top + r.height / 2];
    }
    function layoutWires() {
      const s = stage.getBoundingClientRect();
      svg.setAttribute('viewBox', `0 0 ${s.width} ${s.height}`);
      WIRES.forEach(([a, b]) => {
        const [x1, y1] = center(nodes[a]), [x2, y2] = center(nodes[b]);
        const mx = (x1 + x2) / 2;
        const d = narrow.matches
          ? `M${x1},${y1} C${x1},${(y1 + y2) / 2} ${x2},${(y1 + y2) / 2} ${x2},${y2}`
          : `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`;
        paths[a + '-' + b].setAttribute('d', d);
      });
    }

    // Scenarios: each step sets active nodes/wires, packets, instance state and metrics.
    const SCENARIOS = {
      normal: [
        { t: 'Static files come from the CDN', p: 'Images, CSS and JavaScript are cached at CloudFront edge locations close to the visitor, so most of the page never touches the servers.',
          why: '<b>Why it matters:</b> the origin only handles the requests that actually need it.', on: ['users', 'cdn'], wires: ['users-cdn'], m: [1200, 85, 32, 0] },
        { t: 'Dynamic requests go through the load balancer', p: 'The ALB spreads API calls across healthy instances in two availability zones. Instances that fail the health check stop getting traffic.',
          why: '<b>Why it matters:</b> no single server is a single point of failure.', on: ['users', 'lb', 'tier'], wires: ['users-lb', 'lb-tier'], m: [1200, 92, 35, 0] },
        { t: 'Reads hit the Redis cache first', p: 'Frequently read data is served from ElastiCache in under a millisecond. Only cache misses go to the database.',
          why: '<b>Why it matters:</b> the database spends its capacity on writes and the queries that need it.', on: ['tier', 'cache'], wires: ['lb-tier', 'tier-cache'], m: [1200, 88, 34, 0] },
        { t: 'Writes go to the primary and are copied to the standby', p: 'RDS Multi-AZ writes every change synchronously to a standby in another availability zone, ready to take over.',
          why: '<b>Why it matters:</b> a lost zone does not mean lost data.', on: ['tier', 'dbP', 'dbS'], wires: ['tier-dbP', 'dbP-dbS'], m: [1200, 95, 36, 0] },
      ],
      spike: [
        { t: 'Traffic jumps 5× in two minutes', p: 'A campaign goes live. Requests climb from 1,200 to 6,000 per second and CPU on the two running instances passes 85%.',
          why: '<b>Watch:</b> latency starts to rise before anything fails.', on: ['users', 'lb', 'tier'], wires: ['users-lb', 'lb-tier'], hot: [0, 1], heavy: true, m: [6000, 240, 88, 0.2] },
        { t: 'A CloudWatch alarm triggers the Auto Scaling group', p: 'Average CPU above 70% for two periods fires the target-tracking policy. The ASG launches two more instances from the launch template.',
          why: '<b>Why it matters:</b> nobody gets paged to add servers by hand.', on: ['tier'], wires: ['lb-tier'], hot: [0, 1], add: [2, 3], heavy: true, m: [6000, 210, 80, 0.1] },
        { t: 'New instances pass health checks and join', p: 'Once each instance answers its health check, the ALB starts sending it traffic. Load spreads across four instances and CPU drops back to about 45%.',
          why: '<b>Why it matters:</b> traffic only reaches instances that are ready.', on: ['lb', 'tier', 'cache'], wires: ['users-lb', 'lb-tier', 'tier-cache'], add: [2, 3], fresh: [2, 3], heavy: true, m: [6000, 105, 46, 0] },
        { t: 'Traffic falls and the group scales back in', p: 'After the cooldown the ASG terminates the extra instances, oldest first, so you stop paying for capacity you no longer need.',
          why: '<b>Why it matters:</b> scaling down is as important for cost as scaling up is for uptime.', on: ['tier'], wires: ['lb-tier'], m: [1300, 90, 36, 0] },
      ],
      failure: [
        { t: 'The primary database in AZ a fails', p: 'The instance hosting the primary goes down. Writes start failing, and reads that miss the cache fail too.',
          why: '<b>Watch:</b> cached reads keep working, so most users barely notice.', on: ['tier', 'dbP'], bad: ['dbP'], badWires: ['tier-dbP'], wires: ['tier-cache'], m: [1200, 180, 30, 4.8] },
        { t: 'RDS promotes the standby in AZ b', p: 'Multi-AZ detects the failure and promotes the standby to primary, usually within one to two minutes. No data is lost because replication was synchronous.',
          why: '<b>Why it matters:</b> failover is automatic, with no restore from backup.', on: ['dbS'], bad: ['dbP'], good: ['dbS'], wires: ['dbP-dbS'], m: [1200, 150, 30, 2.1] },
        { t: 'The app reconnects through the same endpoint', p: 'The database DNS name now points at the new primary. The app’s connection pool retries and reconnects, so no config change or deploy is needed.',
          why: '<b>Why it matters:</b> the app depends on an endpoint, not an IP address.', on: ['tier', 'dbS'], bad: ['dbP'], good: ['dbS'], wires: ['tier-dbP'], swapDb: true, m: [1200, 98, 34, 0] },
        { t: 'A new standby is built in AZ a', p: 'RDS replaces the failed instance and resyncs it as the new standby. The system is back to full redundancy without anyone touching it.',
          why: '<b>Why it matters:</b> recovery ends with the redundancy restored, not just the site back up.', on: ['dbP', 'dbS'], good: ['dbP', 'dbS'], wires: ['dbP-dbS'], swapDb: true, rebuilt: true, m: [1200, 95, 35, 0] },
      ],
    };

    let scenario = 'normal', idx = 0, auto, packets = [];
    const dbPLabel = nodes.dbP.querySelector('strong'), dbSLabel = nodes.dbS.querySelector('strong');

    function paint() {
      const step = SCENARIOS[scenario][idx];
      Object.values(nodes).forEach(n => n.classList.remove('on', 'bad', 'good', 'dim'));
      Object.values(paths).forEach(p => p.classList.remove('on', 'bad'));
      (step.on || []).forEach(k => nodes[k].classList.add('on'));
      (step.bad || []).forEach(k => { nodes[k].classList.remove('on'); nodes[k].classList.add('bad'); });
      (step.good || []).forEach(k => { nodes[k].classList.remove('on'); nodes[k].classList.add('good'); });
      (step.wires || []).forEach(k => paths[k].classList.add('on'));
      (step.badWires || []).forEach(k => paths[k].classList.add('on', 'bad'));
      inst.forEach((el, i) => {
        el.classList.toggle('is-hidden', i >= 2 && !(step.add || []).includes(i));
        el.classList.toggle('hot', (step.hot || []).includes(i));
        el.classList.toggle('new', (step.fresh || []).includes(i));
        el.querySelector('i').textContent = (step.hot || []).includes(i) ? 'cpu 88%' : (step.add || []).includes(i) && !(step.fresh || []).includes(i) ? 'launching' : 'healthy';
      });
      // Database labels during failover
      if (scenario === 'failure') {
        dbPLabel.textContent = step.swapDb ? (step.rebuilt ? 'Standby DB' : 'Failed DB') : 'Primary DB';
        dbSLabel.textContent = idx >= 1 ? 'Primary DB' : 'Standby DB';
        if (idx === 0) dbPLabel.textContent = 'Primary DB';
      } else { dbPLabel.textContent = 'Primary DB'; dbSLabel.textContent = 'Standby DB'; }

      textEl.innerHTML = '';
      const s = document.createElement('span'); s.className = 'sd-step'; s.textContent = `Step ${idx + 1} of ${SCENARIOS[scenario].length}`;
      const h = document.createElement('h3'); h.textContent = step.t;
      const p = document.createElement('p'); p.textContent = step.p;
      textEl.append(s, h, p);
      whyEl.innerHTML = step.why;
      const [rps, p95, cpu, err] = step.m;
      mRps.textContent = rps.toLocaleString('en-US');
      mP95.textContent = p95 + ' ms';
      mCpu.textContent = cpu + '%';
      mErr.textContent = err.toFixed(1) + '%';
      [mP95, mCpu, mErr].forEach(el => el.style.color = '');
      if (p95 > 150) mP95.style.color = 'var(--accent-ink)';
      if (cpu > 75) mCpu.style.color = 'var(--accent-ink)';
      if (err > 1) mErr.style.color = 'var(--danger)';
      dotsEl.querySelectorAll('button').forEach((b, i) => { if (i === idx) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
      requestAnimationFrame(layoutWires);
      spawnPackets(step);
    }

    function buildDots() {
      dotsEl.innerHTML = '';
      SCENARIOS[scenario].forEach((_, i) => {
        const b = document.createElement('button');
        b.type = 'button'; b.setAttribute('aria-label', `Go to step ${i + 1}`);
        b.addEventListener('click', () => { idx = i; paint(); restartAuto(); });
        dotsEl.append(b);
      });
    }

    // Packets travelling along active wires
    function spawnPackets(step) {
      packets.forEach(p => p.el.remove());
      packets = [];
      if (reduced) return;
      const list = [...(step.wires || []).map(k => [k, false]), ...(step.badWires || []).map(k => [k, true])];
      list.forEach(([k, bad]) => {
        const n = step.heavy ? 4 : 2;
        for (let i = 0; i < n; i++) {
          const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
          c.setAttribute('r', '3.5');
          if (bad) c.classList.add('bad');
          svg.append(c);
          packets.push({ el: c, path: paths[k], t: i / n, bad });
        }
      });
    }
    let last = performance.now();
    function frame(now) {
      const dt = Math.min(50, now - last); last = now;
      packets.forEach(p => {
        const len = p.path.getTotalLength();
        if (!len) return;
        p.t = (p.t + dt / (p.bad ? 1100 : 1500)) % 1;
        const t = p.bad ? Math.min(p.t, 0.55) : p.t; // failing requests stop halfway
        const pt = p.path.getPointAtLength(t * len);
        p.el.setAttribute('cx', pt.x); p.el.setAttribute('cy', pt.y);
        p.el.style.opacity = p.bad && p.t > 0.55 ? 0 : 1;
      });
      requestAnimationFrame(frame);
    }
    if (!reduced) requestAnimationFrame(frame);

    function restartAuto() {
      clearInterval(auto);
      if (reduced) return;
      auto = setInterval(() => {
        if (document.hidden) return;
        idx = (idx + 1) % SCENARIOS[scenario].length; paint();
      }, 6500);
    }

    tabs.forEach(tab => tab.addEventListener('click', () => {
      tabs.forEach(t => t.setAttribute('aria-selected', String(t === tab)));
      scenario = tab.dataset.scenario; idx = 0; buildDots(); paint(); restartAuto();
    }));
    nextBtn.addEventListener('click', () => { idx = (idx + 1) % SCENARIOS[scenario].length; paint(); restartAuto(); });
    restartBtn.addEventListener('click', () => { idx = 0; paint(); restartAuto(); });
    addEventListener('resize', layoutWires);
    narrow.addEventListener?.('change', layoutWires);

    buildDots(); paint();
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { restartAuto(); layoutWires(); io.disconnect(); } }, { threshold: 0.3 });
      io.observe(sd);
    } else restartAuto();
  }

  /* =====================================================================
     2. Kubernetes lab: scale, drain, rolling update, crash loop
     ===================================================================== */
  document.querySelectorAll('[data-k8s]').forEach(root => {
    const term = root.querySelector('.k8s-term');
    const nodeEls = Object.fromEntries([...root.querySelectorAll('.k8s-node')].map(n => [n.dataset.node, n]));
    const pendingEl = root.querySelector('.k8s-pending');
    const metaEl = root.querySelector('[data-k8s-meta]');
    const captionEl = root.querySelector('.k8s-caption');
    const tabs = [...root.querySelectorAll('[data-k8s-scenario]')];
    const replay = root.querySelector('[data-k8s-replay]');
    const NODES = ['node-a', 'node-b', 'node-c'];

    let pods = [], cordoned = new Set(), timers = [], seq = 0, image = 'web:v1';
    const id = () => 'web-7f9c-' + Math.random().toString(36).slice(2, 7);
    const later = (ms, fn) => timers.push(setTimeout(fn, reduced ? 0 : ms));

    function initial() {
      pods = [
        { name: id(), node: 'node-a', status: 'Running', v: 1, r: 0 },
        { name: id(), node: 'node-b', status: 'Running', v: 1, r: 0 },
        { name: id(), node: 'node-c', status: 'Running', v: 1, r: 0 },
      ];
      cordoned = new Set(); image = 'web:v1';
    }
    function leastLoaded() {
      const ok = NODES.filter(n => !cordoned.has(n));
      return ok.sort((a, b) => pods.filter(p => p.node === a && p.status !== 'Terminating').length - pods.filter(p => p.node === b && p.status !== 'Terminating').length)[0];
    }
    function log(text, cls = '') {
      const d = document.createElement('div');
      d.textContent = text; if (cls) d.className = cls;
      term.append(d);
      while (term.children.length > 16) term.firstElementChild.remove();
    }
    function caption(t) { captionEl.textContent = t; }
    function render() {
      NODES.forEach(n => {
        const el = nodeEls[n];
        el.classList.toggle('cordoned', cordoned.has(n));
        el.querySelector('header small').textContent = cordoned.has(n) ? 'SchedulingDisabled' : 'Ready';
        const box = el.querySelector('.k8s-pods');
        box.innerHTML = '';
        pods.filter(p => p.node === n).forEach(p => box.append(podEl(p)));
      });
      const pend = pods.filter(p => !p.node);
      pendingEl.innerHTML = '';
      if (!pend.length) pendingEl.textContent = 'Scheduler queue: empty';
      else { pendingEl.append('Scheduler queue: '); pend.forEach(p => pendingEl.append(podEl(p))); }
      const ready = pods.filter(p => p.status === 'Running').length;
      const desired = pods.filter(p => p.status !== 'Terminating').length;
      metaEl.innerHTML = '';
      [['deployment', 'web'], ['image', image], ['ready', `${ready}/${desired}`], ['nodes', `${NODES.length - cordoned.size}/3 schedulable`]].forEach(([k, v]) => {
        const s = document.createElement('span'); s.append(k + ': '); const b = document.createElement('b'); b.textContent = v; s.append(b); metaEl.append(s);
      });
    }
    function podEl(p) {
      const d = document.createElement('div');
      d.className = `k8s-pod ${p.status}${p.v === 2 ? ' v2' : ''}`;
      const s = document.createElement('span'); s.textContent = p.name;
      const i = document.createElement('i'); i.textContent = p.status === 'CrashLoopBackOff' ? `CrashLoop ×${p.r}` : p.status;
      d.append(s, i);
      return d;
    }
    const set = (p, status) => { p.status = status; render(); };

    const SCENARIOS = {
      scale() {
        caption('Scale the deployment from 3 to 6 replicas and watch the scheduler place the new pods.');
        log('kubectl get pods -o wide', 'cmd'); log('3 pods Running across node-a, node-b, node-c', 'dim');
        later(1200, () => {
          log('kubectl scale deployment/web --replicas=6', 'cmd'); log('deployment.apps/web scaled', 'ok');
          const fresh = [0, 1, 2].map(() => ({ name: id(), node: null, status: 'Pending', v: 1, r: 0 }));
          pods.push(...fresh); render();
          caption('Three new pods are Pending: the ReplicaSet created them, but no node is assigned yet.');
          fresh.forEach((p, k) => later(1400 + k * 700, () => {
            p.node = leastLoaded(); p.status = 'ContainerCreating'; render();
            log(`Scheduled ${p.name} → ${p.node}`, 'dim');
            caption('The scheduler picks the node with the most free capacity for each pod, spreading them out.');
            later(1300, () => set(p, 'Running'));
          }));
          later(5200, () => { log('kubectl get deploy web', 'cmd'); log('NAME  READY  UP-TO-DATE  AVAILABLE\nweb   6/6    6           6', 'ok'); caption('6/6 ready. Each node now runs two replicas, so losing one node only takes out a third of capacity.'); });
        });
      },
      drain() {
        initial();
        pods.push({ name: id(), node: 'node-b', status: 'Running', v: 1, r: 0 }, { name: id(), node: 'node-a', status: 'Running', v: 1, r: 0 }); render();
        caption('node-b needs patching. Drain it safely so its pods move without downtime.');
        log('kubectl drain node-b --ignore-daemonsets', 'cmd');
        later(900, () => { cordoned.add('node-b'); render(); log('node/node-b cordoned', 'warn'); caption('Cordon first: node-b is marked SchedulingDisabled, so nothing new lands there.'); });
        later(2300, () => {
          const victims = pods.filter(p => p.node === 'node-b');
          victims.forEach((p, k) => later(k * 900, () => {
            log(`evicting pod default/${p.name}`, 'dim'); set(p, 'Terminating');
            const repl = { name: id(), node: null, status: 'Pending', v: 1, r: 0 }; pods.push(repl); render();
            caption('Each eviction respects the PodDisruptionBudget. The ReplicaSet creates a replacement on a healthy node.');
            later(900, () => { repl.node = leastLoaded(); repl.status = 'ContainerCreating'; render(); });
            later(1600, () => { pods = pods.filter(x => x !== p); set(repl, 'Running'); });
          }));
          later(victims.length * 900 + 2200, () => { log('node/node-b drained', 'ok'); caption('node-b is empty and safe to patch or reboot. All replicas kept running elsewhere the whole time.'); });
          later(victims.length * 900 + 4200, () => { log('kubectl uncordon node-b', 'cmd'); cordoned.delete('node-b'); render(); log('node/node-b uncordoned', 'ok'); caption('Uncordon to bring it back. New pods can land there again, but existing pods are not moved back automatically.'); });
        });
      },
      rollout() {
        caption('Roll out web:v2 with maxSurge=1 and maxUnavailable=0, so capacity never drops.');
        log('kubectl set image deployment/web web=web:v2', 'cmd'); log('deployment.apps/web image updated', 'ok');
        image = 'web:v2'; render();
        const old = pods.filter(p => p.v === 1);
        old.forEach((o, k) => later(900 + k * 2600, () => {
          const n = { name: id(), node: null, status: 'Pending', v: 2, r: 0 }; pods.push(n); render();
          caption(`Surge: one v2 pod is created before any v1 pod is removed (${k + 1} of ${old.length}).`);
          later(700, () => { n.node = leastLoaded(); n.status = 'ContainerCreating'; render(); });
          later(1500, () => { set(n, 'Running'); log(`${n.name} ready (readinessProbe passed)`, 'dim'); set(o, 'Terminating'); caption('The new pod passed its readiness probe, so the old one can be terminated.'); });
          later(2300, () => { pods = pods.filter(x => x !== o); render(); });
        }));
        later(900 + old.length * 2600 + 300, () => { log('kubectl rollout status deployment/web', 'cmd'); log('deployment "web" successfully rolled out', 'ok'); caption('All replicas are on v2. If something looks wrong: kubectl rollout undo deployment/web.'); });
      },
      crash() {
        caption('Ship a release with a missing environment variable and debug the crash loop.');
        log('kubectl set image deployment/web web=web:v3-bad', 'cmd');
        image = 'web:v3-bad'; render();
        const bad = { name: id(), node: null, status: 'Pending', v: 2, r: 0 };
        later(800, () => { pods.push(bad); bad.node = leastLoaded(); bad.status = 'ContainerCreating'; render(); });
        later(1800, () => { bad.r = 1; set(bad, 'Error'); caption('The container starts and exits immediately.'); });
        later(2800, () => { bad.r = 3; set(bad, 'CrashLoopBackOff'); log('kubectl get pods', 'cmd'); log(`${bad.name}  0/1  CrashLoopBackOff  3`, 'bad'); caption('Kubernetes keeps restarting it with growing back-off. Old pods keep serving because maxUnavailable=0.'); });
        later(4600, () => { log(`kubectl logs ${bad.name} --previous`, 'cmd'); log('Error: DATABASE_URL is not set', 'bad'); log('process exited with code 1', 'dim'); caption('Logs from the previous container show the cause: a config value missing from the new release.'); });
        later(6600, () => { bad.r = 5; render(); log('kubectl rollout undo deployment/web', 'cmd'); log('deployment.apps/web rolled back', 'ok'); image = 'web:v1'; set(bad, 'Terminating'); caption('Roll back first to stop the bleeding, then fix the config in Git.'); });
        later(7600, () => { pods = pods.filter(x => x !== bad); render(); log('kubectl rollout status deployment/web', 'cmd'); log('deployment "web" successfully rolled out', 'ok'); caption('Back to 3/3 healthy on the last good version. Users never saw an error.'); });
      },
    };

    function run(name) {
      timers.forEach(clearTimeout); timers = [];
      term.innerHTML = ''; initial(); render();
      SCENARIOS[name]();
    }
    let current = tabs.find(t => t.getAttribute('aria-selected') === 'true')?.dataset.k8sScenario || 'scale';
    tabs.forEach(tab => tab.addEventListener('click', () => {
      tabs.forEach(t => t.setAttribute('aria-selected', String(t === tab)));
      current = tab.dataset.k8sScenario; run(current);
    }));
    replay?.addEventListener('click', () => run(current));
    initial(); render();
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { run(current); io.disconnect(); } }, { threshold: 0.3 });
      io.observe(root);
    } else run(current);
  });
})();

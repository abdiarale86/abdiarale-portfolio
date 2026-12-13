/* abdiarale.com — shared behaviour: theme, header, menu, search, loader, reveal, rail */
(() => {
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = {
    get(k, s = localStorage) { try { return s.getItem(k); } catch { return null; } },
    set(k, v, s = localStorage) { try { s.setItem(k, v); } catch {} },
  };

  /* ---------- Theme ---------- */
  document.querySelectorAll('[data-theme-toggle]').forEach(btn => {
    btn.addEventListener('click', () => {
      const next = root.dataset.theme === 'light' ? 'dark' : 'light';
      if (next === 'light') root.dataset.theme = 'light'; else delete root.dataset.theme;
      store.set('abdi-theme', next);
    });
  });

  /* ---------- Header state ---------- */
  const header = document.querySelector('.site-header');
  const onScroll = () => header && header.classList.toggle('is-scrolled', scrollY > 8);
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- Mobile menu ---------- */
  const menuBtn = document.querySelector('[data-menu-toggle]');
  const menu = document.querySelector('[data-mobile-menu]');
  if (menuBtn && menu) {
    menuBtn.addEventListener('click', () => {
      const open = menu.classList.toggle('is-open');
      menuBtn.setAttribute('aria-expanded', String(open));
      header.classList.add('is-scrolled');
    });
    menu.addEventListener('click', e => { if (e.target.closest('a')) { menu.classList.remove('is-open'); menuBtn.setAttribute('aria-expanded', 'false'); } });
  }

  /* ---------- Loader (first visit per session) ---------- */
  if (root.classList.contains('is-loading')) {
    store.set('abdi-loaded', '1', sessionStorage);
    const list = document.querySelector('.loader-lines');
    const lines = [
      ['terraform init', ''], ['Initializing provider plugins…', 'dim'],
      ['terraform apply -auto-approve', ''], ['Apply complete! Resources: 24 added.', 'ok'],
      ['kubectl rollout status deploy/portfolio', ''], ['deployment "portfolio" successfully rolled out', 'ok'],
    ];
    lines.forEach(([t, c], i) => setTimeout(() => {
      if (!list) return;
      const li = document.createElement('li');
      li.textContent = (c ? '' : '$ ') + t;
      if (c) li.className = c;
      list.append(li);
      if (list.children.length > 5) list.firstElementChild.remove();
    }, 200 + i * 360));
    setTimeout(() => root.classList.remove('is-loading'), 3200);
  }

  /* ---------- Reveal on scroll ---------- */
  const revealEls = document.querySelectorAll('[data-reveal]');
  if ('IntersectionObserver' in window && !reduced) {
    const io = new IntersectionObserver(entries => entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
    }), { rootMargin: '0px 0px -8% 0px' });
    revealEls.forEach(el => io.observe(el));
  } else revealEls.forEach(el => el.classList.add('is-in'));

  /* ---------- Section rail ---------- */
  const rail = document.querySelector('[data-rail]');
  if (rail && 'IntersectionObserver' in window) {
    rail.hidden = false;
    const links = [...rail.querySelectorAll('a')];
    const sections = links.map(a => document.querySelector(a.getAttribute('href'))).filter(Boolean);
    const io = new IntersectionObserver(entries => entries.forEach(e => {
      if (!e.isIntersecting) return;
      links.forEach(a => a.classList.toggle('is-active', a.getAttribute('href') === '#' + e.target.id));
    }), { rootMargin: '-45% 0px -50% 0px' });
    sections.forEach(s => io.observe(s));
    const toggle = () => rail.classList.toggle('is-visible', scrollY > innerHeight * 0.7);
    addEventListener('scroll', toggle, { passive: true });
    toggle();
  }

  /* ---------- Copy buttons ---------- */
  document.querySelectorAll('[data-copy]').forEach(btn => {
    btn.addEventListener('click', async e => {
      e.preventDefault();
      try { await navigator.clipboard.writeText(btn.dataset.copy); btn.textContent = 'Copied'; }
      catch { btn.textContent = btn.dataset.copy; }
      setTimeout(() => (btn.textContent = 'Copy'), 1800);
    });
  });

  /* ---------- Search (Ctrl/⌘ K) ---------- */
  const INDEX = [
    { t: 'Home', u: '/', k: 'page', d: 'cloud devops engineer abdi arale' },
    { t: 'Projects', u: '/projects', k: 'page', d: 'terraform aws eks iam node case studies problems solved' },
    { t: 'Lab', u: '/lab', k: 'page', d: 'kubernetes lab scale drain rolling update crash loop pipeline' },
    { t: 'Experience', u: '/experience', k: 'page', d: 'octelligence cbsa softchoice work history' },
    { t: 'About', u: '/about', k: 'page', d: 'bio education certifications skills' },
    { t: 'Contact', u: '/contact', k: 'page', d: 'email linkedin github hire message question form' },
    { t: 'Case study: Secure GitOps platform on Amazon EKS', u: '/projects/eks-gitops-platform', k: 'case study', d: 'eks argo cd helm terraform online boutique gitops kubernetes kyverno cosign sigstore sbom syft trivy supply chain security' },
    { t: 'Case study: Retiring a shared AWS root account', u: '/projects/nexacore-iam', k: 'case study', d: 'nexacore iam cloudtrail mfa least privilege terraform root access audit' },
    { t: 'Case study: ServiceHub three-tier AWS platform', u: '/projects/servicehub', k: 'case study', d: 'servicehub terraform modules vpc alb asg rds redis nat imdsv2 security groups' },
    { t: 'Case study: Secure file hosting', u: '/projects/secure-file-hosting', k: 'case study', d: 'node express mongodb jwt bcrypt multer auth upload ownership' },
    { t: 'System design: what happens when things change?', u: '/#system-design', k: 'simulation', d: 'traffic spike auto scaling database failover multi-az cdn cache' },
    { t: 'Kubernetes lab', u: '/lab#k8s', k: 'simulation', d: 'kubectl scale drain cordon rollout crashloopbackoff rollback' },
    { t: 'Case study: One domain. One 404.', u: '/#debugging', k: 'case study', d: 'amplify 404 amazons3 web_compute dns debugging' },
    { t: 'Cloud Engineer — Octelligence Inc.', u: '/experience#octelligence', k: 'experience', d: 'migration terraform enterprise toronto multi-region' },
    { t: 'DevOps Engineer — CBSA', u: '/experience#cbsa', k: 'experience', d: 'landing zones terraform argo cd prometheus grafana government' },
    { t: 'Cloud Engineer — Softchoice', u: '/experience#softchoice', k: 'experience', d: 'consulting snyk trivy sonarqube vault training nextgen' },
    { t: 'Certifications & clearance', u: '/about#certifications', k: 'about', d: 'aws solutions architect saa-c03 terraform associate secret clearance' },
    { t: 'Technical skills', u: '/about#skills', k: 'about', d: 'aws vpc ec2 ecs s3 rds cloudformation ansible docker kubernetes helm cloudwatch python bash linux' },
  ];
  let dialog, input, results, sel = 0, matches = [];
  function build() {
    dialog = document.createElement('div');
    dialog.className = 'search'; dialog.hidden = true;
    dialog.setAttribute('role', 'dialog'); dialog.setAttribute('aria-modal', 'true'); dialog.setAttribute('aria-label', 'Search');
    dialog.innerHTML = '<div class="search-panel"><label class="search-input"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input type="search" placeholder="Search projects, experience, skills…" aria-label="Search" autocomplete="off"><kbd>Esc</kbd></label><div class="search-results" role="listbox"></div></div>';
    document.body.append(dialog);
    input = dialog.querySelector('input'); results = dialog.querySelector('.search-results');
    input.addEventListener('input', render);
    dialog.addEventListener('click', e => { if (e.target === dialog) close(); });
    input.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { sel = Math.min(sel + 1, matches.length - 1); paint(); e.preventDefault(); }
      if (e.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); paint(); e.preventDefault(); }
      if (e.key === 'Enter' && matches[sel]) { location.href = matches[sel].u; close(); }
    });
  }
  function render() {
    const q = input.value.trim().toLowerCase();
    matches = INDEX.filter(i => !q || q.split(/\s+/).every(w => (i.t + ' ' + i.d + ' ' + i.k).toLowerCase().includes(w)));
    sel = 0;
    results.innerHTML = matches.length
      ? matches.map((m, i) => `<a href="${m.u}" role="option" data-i="${i}"><strong></strong><small>${m.k}</small></a>`).join('')
      : '<p class="search-empty">No results</p>';
    results.querySelectorAll('a').forEach((a, i) => { a.querySelector('strong').textContent = matches[i].t; a.addEventListener('click', close); });
    paint();
  }
  function paint() { results.querySelectorAll('a').forEach((a, i) => a.setAttribute('aria-selected', String(i === sel))); }
  let lastFocus;
  function open() { if (!dialog) build(); lastFocus = document.activeElement; dialog.hidden = false; input.value = ''; render(); input.focus(); }
  function close() { if (dialog) dialog.hidden = true; if (lastFocus) lastFocus.focus(); }
  document.querySelectorAll('[data-search-open]').forEach(b => b.addEventListener('click', open));
  document.querySelectorAll('[data-mod-key]').forEach(k => { if (/Mac|iPhone|iPad/.test(navigator.platform)) k.textContent = '⌘ K'; });
  addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); dialog && !dialog.hidden ? close() : open(); }
    if (e.key === 'Escape' && dialog && !dialog.hidden) close();
    if (e.key === '/' && !/input|textarea/i.test(document.activeElement.tagName) && (!dialog || dialog.hidden)) { e.preventDefault(); open(); }
  });

  /* ---------- Message form ("Have a question? Send me a message") ----------
     Delivered by FormSubmit (formsubmit.co) to the address in data-endpoint. */
  document.querySelectorAll('[data-contact-form]').forEach(form => {
    const status = form.querySelector('.form-status');
    const btn = form.querySelector('button[type="submit"]');
    const say = (msg, cls) => { status.textContent = msg; status.className = 'form-status ' + (cls || ''); };
    form.querySelectorAll('[data-topic]').forEach(b => b.addEventListener('click', () => {
      const ta = form.querySelector('textarea');
      ta.value = b.dataset.topic + (ta.value ? '\n\n' + ta.value : '');
      ta.focus();
    }));
    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (!form.reportValidity()) return;
      const data = Object.fromEntries(new FormData(form));
      if (data._honey) return; // bot
      btn.disabled = true; say('Sending…');
      try {
        const res = await fetch(form.dataset.endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ ...data, _subject: 'Portfolio message from ' + data.name, _template: 'table', _captcha: 'false' }),
        });
        const out = await res.json().catch(() => ({}));
        if (!res.ok || String(out.success) === 'false') throw new Error(out.message || 'Request failed');
        form.reset();
        say('Thanks! Your message is on its way. I’ll reply by email.', 'ok');
      } catch {
        say('Couldn’t send right now. Please email A.arale86@gmail.com directly.', 'err');
      } finally { btn.disabled = false; }
    });
  });

  /* ---------- Case study table of contents ---------- */
  const toc = document.querySelector('[data-toc]');
  if (toc && 'IntersectionObserver' in window) {
    const links = [...toc.querySelectorAll('a')];
    const io = new IntersectionObserver(entries => entries.forEach(e => {
      if (e.isIntersecting) links.forEach(a => a.classList.toggle('is-active', a.getAttribute('href') === '#' + e.target.id));
    }), { rootMargin: '-30% 0px -60% 0px' });
    links.forEach(a => { const s = document.querySelector(a.getAttribute('href')); if (s) io.observe(s); });
  }

  /* ---------- Footer year ---------- */
  document.querySelectorAll('[data-year]').forEach(el => (el.textContent = new Date().getFullYear()));
})();

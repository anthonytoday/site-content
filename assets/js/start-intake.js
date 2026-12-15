(function(){
  // ---- CONFIG ----
  var ENDPOINT    = "https://api.web3forms.com/submit";
  var ACCESS_KEY  = "c11e0f6b-725b-41be-a276-e2427ef8c1b3";
  var AFFILIATE   = "https://affiliate.notion.so/anthony-today";
  var TEMPLATES   = "https://www.notion.com/@anthonytoday";
  var CHALLENGES  = "/notion/challenges/";
  var MIN_PROBLEM = 40;

  // ---- TEST MODE: append ?test=1 to the URL. Shows the outcome, skips every network call. ----
  var TEST_MODE = /[?&]test=1(&|$)/.test(location.search);

  // ---- Fit rule (single source of truth) ----
  function fit(d){
    return (d.need === 'scratch' || d.need === 'messy' || d.need === 'automate')
      && (d.size === '5-24' || d.size === '25+')
      && (d.role === 'owner' || d.role === 'lead')
      && (d.timeline === 'now' || d.timeline === '1-3months')
      && d.budget !== 'under-1k';
  }
  function reason(d){
    if (fit(d)) return 'fit';
    if (d.need === 'personal') return 'personal';
    if (d.size === '1-4') return 'small';
    if (d.budget === 'under-1k') return 'budget';
    if (d.role === 'member') return 'member';
    if (d.timeline === 'later') return 'later';
    return 'fit';
  }

  function esc(s){
    return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  function testBanner(ok, why, d){
    var color = ok ? '#0F7A32' : '#6B7280';
    return '<div style="border:2px dashed '+color+';border-radius:12px;padding:16px 18px;margin:0 0 20px;font-size:14px;line-height:1.55;background:#fff">'
      + '<div style="font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:'+color+';font-size:12px;margin-bottom:8px">TEST MODE</div>'
      + '<div><b>Outcome: ' + (ok ? 'FIT' : 'NOT A FIT') + '.</b> Reason: ' + esc(why) + '</div>'
      + '<div style="margin-top:6px;color:#334">Q1 ' + esc(d.need) + ' &middot; Q2 ' + esc(d.size) + ' &middot; Q3 ' + esc(d.role) + ' &middot; Q4 ' + esc(d.timeline)
      + ' &middot; Q5 ' + esc(d.budget) + ' &middot; Q6 ' + d.problem.trim().length + ' chars</div>'
      + '<div style="margin-top:10px;color:#6B7280">Nothing is sent in test mode, at any step. Remove <code>?test=1</code> from the URL to run it for real.</div>'
      + '</div>';
  }

  var form = document.getElementById('qf-form');

  // selected-state styling
  var groups = document.querySelectorAll('.opts');
  for (var gi = 0; gi < groups.length; gi++) {
    (function(g){
      g.addEventListener('change', function(){
        var opts = g.querySelectorAll('.opt');
        for (var i = 0; i < opts.length; i++) {
          if (opts[i].querySelector('input').checked) { opts[i].classList.add('sel'); } else { opts[i].classList.remove('sel'); }
        }
      });
    })(groups[gi]);
  }

  // preselect question 1 from the Notion page (?need=scratch|messy|automate)
  (function(){
    var m = /[?&]need=(scratch|messy|automate)(&|$)/.exec(location.search);
    if (!m) return;
    var el = form.querySelector('input[name="need"][value="' + m[1] + '"]');
    if (el) { el.checked = true; el.dispatchEvent(new Event('change', {bubbles:true})); }
  })();

  // character counter
  (function(){
    var t = document.getElementById('f-problem'), c = document.getElementById('c-problem');
    t.addEventListener('input', function(){
      var n = t.value.trim().length;
      c.textContent = n + ' characters' + (n >= MIN_PROBLEM ? '' : ' · aim for ' + MIN_PROBLEM + '+');
      if (n >= MIN_PROBLEM) { c.classList.add('ok'); } else { c.classList.remove('ok'); }
    });
  })();

  function radio(name){
    var el = form.querySelector('input[name="' + name + '"]:checked');
    return el ? el.value : '';
  }

  var FALLBACK = '<div id="qf-fallback" style="display:none;border:2px solid #B00020;border-radius:12px;padding:16px 18px;margin:20px 0 0;background:#fff;font-size:14.5px;line-height:1.55">'
    + '<b>Your answers may not have reached me.</b><br>'
    + 'A network error blocked the submission. So that nothing is lost, email me at <a href="mailto:admin@anthonytoday.com" style="color:#2251FF;text-decoration:underline">admin@anthonytoday.com</a> or message me on <a href="https://wa.me/33695845150" target="_blank" rel="noopener" style="color:#2251FF;text-decoration:underline">WhatsApp</a>.'
    + '</div>';

  var FIT_VIEW = '<div class="rcard r-hot"><h2>You Are a Fit. Send Me Your Details.</h2>'
    + '<p>Add your details and your answers come straight to me. I reply within one business day.</p></div>'
    + '<div class="lead" id="qf-leadwrap"><div class="lead-t">Where should I reply?</div>'
    + '<form id="qf-lead" novalidate>'
    + '<div class="two">'
    + '<div class="q"><label class="qlabel" for="l-name">Your name</label><input type="text" id="l-name" name="name" required></div>'
    + '<div class="q"><label class="qlabel" for="l-email">Email</label><input type="email" id="l-email" name="email" required></div>'
    + '</div>'
    + '<div class="q"><label class="qlabel" for="l-company">Business name and website</label><input type="text" id="l-company" name="company" placeholder="Acme Studio &middot; acmestudio.com" required></div>'
    + '<label class="consent"><input type="checkbox" id="l-consent" name="consent"><span>Send me the occasional email about building and running Notion systems. Nothing else, and one click to stop.</span></label>'
    + '<input type="checkbox" name="botcheck" id="l-botcheck" style="position:absolute;left:-9999px;opacity:0;height:0;width:0" tabindex="-1" autocomplete="off" aria-label="Leave this field empty">'
    + '<button type="submit" class="submit" id="qf-lead-submit">Send My Answers &rarr;</button>'
    + '<p class="privacy">Your details come straight to me and are never shared. You are only added to a mailing list if you tick the box above. <a href="/privacy/" style="color:inherit">Privacy policy</a>.</p>'
    + '</form></div>'
    + '<div id="qf-done"></div>';

  var DONE_VIEW = '<p class="paynote">Thank you. Your answers are in. I reply within one business day.</p>';

  var REASONS = {
    personal: 'What I build is for teams running a business in Notion. For personal projects and side projects it is more than you need, and you would be paying for structure you will never use.',
    small: 'With fewer than five people, the workspace is still small enough to shape yourselves. Start with the templates below and come back when the team grows.',
    member: 'The project needs someone who can decide on the workspace: the owner, or the person who runs operations. Send this page to them. If they think it makes sense, they fill it in.',
    budget: 'A tailored build usually starts above $1,000, so a project would not lead anywhere useful yet. The resources below get you further for the money. Come back when the budget is ready.',
    later: 'Without a date, a plan goes stale before anyone uses it. Come back when there is a date. The six questions take two minutes and the answer is instant.'
  };

  function notFitView(why){
    return '<div class="rcard r-cold"><h2>Not the Right Moment Yet, and I Would Rather Say So Than Take Your Time for Nothing.</h2>'
      + '<p>If not, I say so and point you somewhere useful.</p>'
      + '<p>' + (REASONS[why] || REASONS.later) + '</p>'
      + '<p>Three things that help in the meantime:</p>'
      + '<ul class="rlist">'
      + '<li><a href="' + AFFILIATE + '" target="_blank" rel="noopener noreferrer sponsored">Try Notion Business</a>: the plan a team runs on, with Notion AI included. Eligible businesses can get free months through the Notion offer</li>'
      + '<li><a href="' + TEMPLATES + '" target="_blank" rel="noopener">My templates</a>: free and paid, one-click duplication</li>'
      + '<li><a href="' + CHALLENGES + '">The 10 Questions Clients Ask Most About Notion</a>, with the answer to each</li>'
      + '</ul>'
      + '<p class="disc">The Notion link is a referral link. If you upgrade through it I may earn a commission, at no cost to you.</p></div>';
  }

  function wireLead(d, why){
    var lead = document.getElementById('qf-lead');
    if (!lead) return;
    lead.addEventListener('submit', function(e){
      e.preventDefault();
      var name = document.getElementById('l-name').value.trim();
      var email = document.getElementById('l-email').value.trim();
      var company = document.getElementById('l-company').value.trim();
      if (!name || !email || !company){ alert('Name, email and business name are all needed.'); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){ alert('That email address does not look right.'); return; }

      var consent = document.getElementById('l-consent').checked;
      var payload = {
        access_key: ACCESS_KEY,
        subject: '[FIT] ' + company + ' | ' + name,
        from_name: 'Notion intake form',
        replyto: email,
        name: name,
        email: email,
        company: company,
        need: d.need,
        budget: d.budget,
        team_size: d.size,
        role: d.role,
        timeline: d.timeline,
        problem: d.problem,
        reason: why,
        marketing_consent: consent ? 'YES' : 'no',
        botcheck: (document.getElementById('l-botcheck') || {}).checked || false,
        submitted_at: new Date().toISOString()
      };

      if (TEST_MODE) {
        if (window.console) { console.log('[test mode] payload not sent', payload); }
      } else {
        fetch(ENDPOINT, {method:'POST', headers:{'Content-Type':'application/json', Accept:'application/json'},
          body:JSON.stringify(payload)})
          .then(function(res){ if(!res.ok){ throw new Error('http ' + res.status); } })
          .catch(function(){ var w=document.getElementById('qf-fallback'); if(w){ w.style.display='block'; } });
      }

      document.getElementById('qf-leadwrap').style.display = 'none';
      document.getElementById('qf-done').innerHTML = DONE_VIEW;
      var top = document.getElementById('qf-result').getBoundingClientRect().top + (window.pageYOffset || 0) - 20;
      window.scrollTo({top: top, behavior:'smooth'});
    });
  }

  form.addEventListener('submit', function(e){
    e.preventDefault();
    var d = {
      need: radio('need'),
      size: radio('size'),
      role: radio('role'),
      timeline: radio('timeline'),
      budget: radio('budget'),
      problem: document.getElementById('f-problem').value || ''
    };

    if (!d.need || !d.size || !d.role || !d.timeline || !d.budget){
      alert('A few answers are still missing.'); return;
    }
    if (d.problem.trim().length < MIN_PROBLEM){
      alert('Question 6 needs a bit more than that. One or two sentences about a recent example.'); return;
    }

    var ok = fit(d);
    var why = reason(d);

    document.getElementById('qf-head').style.display = 'none';
    form.style.display = 'none';
    var r = document.getElementById('qf-result');
    r.innerHTML = (TEST_MODE ? testBanner(ok, why, d) : '') + (ok ? FIT_VIEW + FALLBACK : notFitView(why));
    r.classList.add('on');

    if (ok) { wireLead(d, why); }
    window.scrollTo({top:0, behavior:'smooth'});
  });
})();

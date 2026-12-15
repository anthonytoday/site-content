(function () {
  // Page data comes from the JSON block on /security-check/ (built from _data/security_check.yml).
  var D = JSON.parse(document.getElementById("sc-data").textContent);
  var API = D.api, UI = D.ui, FIRST = D.first, MAT = D.mat;
  var $ = function (id) { return document.getElementById(id); };
  var screens = [].slice.call(document.querySelectorAll(".qf .scr"));
  var qscreens = [].slice.call(document.querySelectorAll(".qf .qscr"));
  var state = { idx: 0, answers: {} };
  var params = new URLSearchParams(location.search);
  var source = (params.get("src") || params.get("utm_source") || "website").slice(0, 30);

  function show(id) {
    screens.forEach(function (s) { s.classList.toggle("on", s.id === id); });
    $("sc-head").style.display = id === "s-profile" ? "" : "none";
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function solo() { return $("f-team").value === "solo"; }
  function applySolo() {
    [].forEach.call(document.querySelectorAll(".qf .solo-only"), function (el) { el.hidden = !solo(); });
    [].forEach.call(document.querySelectorAll(".qf .not-solo"), function (el) { el.hidden = solo(); var i = el.querySelector("input"); if (solo() && i.checked) { i.checked = false; delete state.answers[i.name]; mark(i.name); } });
    [].forEach.call(document.querySelectorAll(".qf .solo-only input"), function (i) { if (!solo() && i.checked) { i.checked = false; delete state.answers[i.name]; mark(i.name); } });
  }
  function mark(name) { [].forEach.call(document.querySelectorAll('.qf input[name="' + name + '"]'), function (o) { o.parentNode.classList.toggle("sel", o.checked); }); }
  // Answers are saved the moment they are picked, so Back and forward never lose them.
  [].forEach.call(document.querySelectorAll(".qf .opt input"), function (inp) {
    inp.addEventListener("change", function () { if (inp.checked) state.answers[inp.name] = inp.value; mark(inp.name); var e = inp.closest(".qscr").querySelector(".err"); if (e) e.textContent = ""; });
  });
  // Is the saved answer valid for the current team size? (Solo: Q7/Q8 take N/A, not "I don't know".)
  function validAnswer(s) {
    var q = s.getAttribute("data-q"), v = state.answers[q];
    if (!v) return false;
    var inp = s.querySelector('input[name="' + q + '"][value="' + v + '"]');
    return !!inp && !inp.closest(".opt").hidden;
  }
  function firstGap() {
    if (!$("f-team").value || !$("f-role").value) return "s-profile";
    for (var i = 0; i < qscreens.length; i++) if (!validAnswer(qscreens[i])) return qscreens[i].id;
    return null;
  }
  // Jump to the exact question (or the profile step) and say why. changed = the server or team size made the old answer invalid.
  function jumpTo(id, changed) {
    if (id === "s-profile") { $("e-profile").textContent = UI["err.required_choice"]; show(id); return; }
    var s = $(id); s.querySelector(".err").textContent = changed ? UI["err.q_changed"] : UI["err.q_unanswered"]; show(id);
  }

  $("b-start").addEventListener("click", function () {
    if (!$("f-team").value || !$("f-role").value) { $("e-profile").textContent = UI["err.required_choice"]; return; }
    $("e-profile").textContent = "";
    applySolo();
    state.idx = 0; show(qscreens[0].id);
  });
  qscreens.forEach(function (s, i) {
    s.querySelector(".nxt").addEventListener("click", function () {
      var q = s.getAttribute("data-q");
      var c = s.querySelector('input[name="' + q + '"]:checked');
      if (!c || c.closest(".opt").hidden) { s.querySelector(".err").textContent = UI["err.q_unanswered"]; return; }
      s.querySelector(".err").textContent = "";
      state.answers[q] = c.value;
      if (i + 1 < qscreens.length) show(qscreens[i + 1].id); else show("s-gate");
    });
    s.querySelector(".back").addEventListener("click", function () { show(i ? qscreens[i - 1].id : "s-profile"); });
  });
  $("b-gate-back").addEventListener("click", function () { show(qscreens[qscreens.length - 1].id); });

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function bar(score) { if (score === null) return "N/A"; var n = Math.floor(score / 10), s = ""; for (var i = 0; i < 10; i++) s += i < n ? "\u25B0" : "\u25B1"; return s; }

  // Email note, held line (only while the real-client lock holds this address) and the dry-run notice.
  function resultExtras(d, card) {
    // After a live submit the result waits for the one-click link: say so, with the address filled in.
    var emailNoteKey = d.emailStatus === "awaiting_confirmation" ? "result.check_inbox" : "result.ready_email_note";
    if (state.email && !d.held && d.emailStatus !== "preview") card.appendChild(el("p", null, UI[emailNoteKey].replace(/\{\{work_email\}\}/, state.email)));
    // Only while the real-client lock holds this address (Worker sets held=false once LIVE_FOR="all").
    if (d.held === true) card.appendChild(el("p", "disc", "Your result is shown above. Keep this page open or save it, as your email copy is not sent yet."));
    if (d.dryRun) { var n = el("p", "disc", "Preview mode: nothing was sent or stored outside the test Worker. "); var pe = el("a", null, "See the email that would be sent"); pe.href = d.previews.email; pe.target = "_blank"; n.appendChild(pe); card.appendChild(n); }
  }

  function renderResult(d) {
    var r = d.result, card = $("r-card");
    card.textContent = "";
    card.setAttribute("data-result-url", d.resultUrl || "");
    // Same content as /r/ (the Worker renders both from the same blocks); the card below is only a fallback.
    if (d.resultHtml) {
      var st = document.createElement("style"); st.textContent = (d.resultCss || "") + ".scres{max-width:none;margin:0;padding:0}.scres h1,.scres h2,.scres h3,.scres h4{text-transform:none;letter-spacing:normal}"; card.appendChild(st);
      var box = document.createElement("div"); box.innerHTML = d.resultHtml; var scr = box.firstChild; card.appendChild(scr);
      // Notes go above the standard footer, as the last lines of the result.
      var notes = el("div", "notes"), foot = scr.querySelector("footer"); scr.insertBefore(notes, foot); resultExtras(d, notes);
      state.result = d;
      return;
    }
    card.appendChild(el("h2", null, "Your Result"));
    card.appendChild(el("div", "lvl", "Overall Level"));
    card.appendChild(el("div", "big", "Level " + r.level + ", " + r.levelName));
    card.appendChild(el("p", null, UI["ui.level_note"].replace("{score}", r.total)));
    var t = el("table", "prof");
    r.domains.forEach(function (x) {
      var tr = el("tr");
      tr.appendChild(el("td", null, x.name));
      tr.appendChild(el("td", "b", bar(x.score)));
      tr.appendChild(el("td", null, x.score === null ? "N/A" : String(x.score)));
      tr.appendChild(el("td", null, x.level ? x.levelName : "N/A"));
      t.appendChild(tr);
    });
    card.appendChild(t);
    var lv = MAT.levels[r.level - 1] || MAT.levels[0];
    var im = el("img", "stair"); im.src = MAT.image_path + r.level + ".png"; im.width = 600; im.alt = "Maturity level " + r.level + " of 5: " + lv.name; card.appendChild(im);
    card.appendChild(el("p", "legend", MAT.footnote));
    r.flags.forEach(function (f, i) { var p = el("div", "flag"); p.appendChild(el("b", null, f.label + " (" + f.q + ").")); p.appendChild(document.createTextNode(" " + f.headline + (i === 0 ? " " + FIRST : ""))); card.appendChild(p); });
    if (r.topRisks.length) {
      card.appendChild(el("h2", null, "Priority Risks"));
      var ol = el("ol", "rlist");
      r.topRisks.forEach(function (x) { ol.appendChild(el("li", null, x.title)); });
      card.appendChild(ol);
    }
    var full = el("p"); var a = el("a", null, "Open your result"); a.href = d.resultUrl; a.rel = "noopener"; a.target = "_blank";
    full.appendChild(a); full.appendChild(document.createTextNode("."));
    card.appendChild(full);
    var cta = el("div", "cta");
    // Paid offers archived (27 Nov 2026): no offer or price here, only the contact page.
    var cp = el("p", null, "Questions about your result? "); var b = el("a", null, "Send me a message"); b.href = "/contact/"; cp.appendChild(b); cp.appendChild(document.createTextNode(".")); cta.appendChild(cp);
    card.appendChild(cta);
    resultExtras(d, card);
    state.result = d;
  }

  // Server said no: show the reason next to the exact field or question and go there.
  function fieldError(id, msg) { $(id).textContent = msg; var f = $(id).parentNode.querySelector("input,select"); if (f) { f.focus(); f.scrollIntoView({ block: "center" }); } }
  function serverError(x) {
    var err = $("e-gate"), f = (x.j.fields || [])[0] || "";
    if (x.status !== 400 || !f) { err.textContent = UI["err.server"]; return; }
    var m = /^answers\.(q\d+)$/.exec(f);
    if (m && $("s-" + m[1])) { var had = !!state.answers[m[1]]; delete state.answers[m[1]]; jumpTo("s-" + m[1], had); return; }
    if (f === "team_size" || f === "role" || f === "plan") { jumpTo("s-profile"); return; }
    if (f === "email_disposable") { fieldError("e-email", UI["err.email_disposable"]); return; }
    if (f === "email") { fieldError("e-email", UI["err.email_invalid"]); return; }
    if (f === "name") { fieldError("e-name", UI["err.name_missing"]); return; }
    if (f === "company") { fieldError("e-company", UI["err.company_missing"]); return; }
    if (f === "country") { fieldError("e-country", UI["err.country_missing"]); return; }
    if (f === "consent") { fieldError("e-consent", UI["err.consent"]); return; }
    err.textContent = UI["err.server"];
  }
  $("f-gate").addEventListener("submit", function (e) {
    e.preventDefault();
    var err = $("e-gate");
    var name = $("f-name").value.trim(), email = $("f-email").value.trim(), company = $("f-company").value.trim(), country = $("f-country").value;
    var bad = false;
    function fe(id, msg) { $(id).textContent = msg || ""; if (msg) bad = true; }
    fe("e-name", !name ? UI["err.name_missing"] : name.length > 60 ? UI["err.too_long_name"] : "");
    fe("e-email", !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? UI["err.email_invalid"] : "");
    fe("e-consent", !$("f-consent").checked ? UI["err.consent"] : "");
    fe("e-company", !company ? UI["err.company_missing"] : company.length > 80 ? UI["err.too_long_company"] : "");
    fe("e-country", !country ? UI["err.country_missing"] : "");
    err.textContent = "";
    if (bad) { var first = document.querySelector("#f-gate .err:not(:empty)"); if (first) fieldError(first.id, first.textContent); return; }
    var gap = firstGap(); if (gap) { var gq = gap.slice(2); jumpTo(gap, gap !== "s-profile" && !!state.answers[gq]); return; }
    state.email = email;
    var btn = $("b-submit"); btn.disabled = true; btn.textContent = UI["result.loading"];
    var body = { team_size: $("f-team").value, role: $("f-role").value, plan: $("f-plan").value || "not_sure", name: name, email: email, company: company,
      country: country, consent: true, source: source, website: $("f-website").value, answers: {},
      "cf-turnstile-response": (document.querySelector('[name="cf-turnstile-response"]') || {}).value || "" };
    qscreens.forEach(function (s) { var q = s.getAttribute("data-q"); body.answers[q] = state.answers[q]; });
    fetch(API + "/submit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (res) { return res.json().then(function (j) { return { status: res.status, j: j }; }); })
      .then(function (x) {
        btn.disabled = false; btn.textContent = UI["gate.submit_button"] + " \u2192";
        if (!x.j.ok && x.status === 403 && window.turnstile) window.turnstile.reset();
        if (!x.j.ok) { serverError(x); return; }
        if (!x.j.result) { err.textContent = UI["err.server"]; return; }
        renderResult(x.j); show("s-result");
      })
      .catch(function () { btn.disabled = false; btn.textContent = UI["gate.submit_button"] + " \u2192"; err.textContent = UI["err.server"]; });
  });

})();

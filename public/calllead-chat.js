/* CallLead website chat widget. Paste: <script src="https://YOUR-APP/calllead-chat.js" data-key="YOUR_KEY" async></script> */
(function () {
  "use strict";
  var script = document.currentScript || document.querySelector('script[data-key][src*="-chat.js"]');
  if (!script || window.__callleadChatLoaded) return;
  var key = script.getAttribute("data-key");
  if (!key) return;
  window.__callleadChatLoaded = true;
  var embedded = script.getAttribute("data-embedded") === "1";
  var siteSkin = script.getAttribute("data-skin") === "site";
  var api = (script.getAttribute("data-api") || new URL(script.src, location.href).origin).replace(/\/$/, "") + "/api/chat/public";
  var LS = "calllead_chat_" + key;
  var cfg = { bot_name: "Assistant", greeting: "Hi! How can I help you today?", theme_color: "#2563eb", ask_email: true };
  var saved = {};
  try { saved = JSON.parse(localStorage.getItem(LS) || "{}") || {}; } catch (e) {}
  if (saved.at && Date.now() - saved.at > 24 * 3600 * 1000) saved = {};
  function persist() { try { localStorage.setItem(LS, JSON.stringify(saved)); } catch (e) {} }

  function http(method, path, body) {
    var opt = { method: method, headers: { "Content-Type": "application/json" } };
    if (body) opt.body = JSON.stringify(Object.assign({ key: key }, body));
    return fetch(api + path, opt).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) { d.__status = r.status; return d; });
    });
  }

  http("GET", "/config?key=" + encodeURIComponent(key)).then(function (c) {
    if (!c || !c.ok) { // chat off, wrong key or website not allowed
      try { console.warn("CallLead chat not shown: " + ((c && c.error) || "unknown reason") + " (key " + key.slice(0, 8) + "...)"); } catch (e) {}
      if (embedded) { var m = document.createElement("p"); m.style.cssText = "font-family:sans-serif;padding:16px"; m.textContent = "Chat is not available right now."; document.body.appendChild(m); }
      return;
    }
    cfg = Object.assign(cfg, c);
    build();
  }).catch(function () {});

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  function build() {
    var host = document.createElement("div");
    host.setAttribute("data-calllead-chat", "");
    document.body.appendChild(host);
    var root = host.attachShadow({ mode: "open" });
    var col = siteSkin ? "#1f5fbf" : cfg.theme_color;
    root.innerHTML =
      "<style>" +
      ":host{all:initial}*{box-sizing:border-box;font-family:system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif}" +
      ".btn{position:fixed;right:20px;bottom:20px;width:56px;height:56px;border-radius:50%;border:0;background:" + col + ";color:#fff;font-size:26px;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.25);z-index:2147483646}" +
      ".panel{position:fixed;right:20px;bottom:88px;width:360px;max-width:calc(100vw - 24px);height:520px;max-height:calc(100vh - 110px);background:#fff;border-radius:14px;box-shadow:0 12px 40px rgba(0,0,0,.28);display:none;flex-direction:column;overflow:hidden;z-index:2147483647;color:#0f172a}" +
      ".panel.open{display:flex}" +
      "@media (max-width:600px){.panel{left:0;right:0;top:0;bottom:0;width:auto;max-width:none;height:100vh;height:100dvh;max-height:none;border-radius:0}.hd{padding-top:8px!important;padding-bottom:8px!important}.form{gap:6px!important;padding:10px!important;overflow-y:auto}}" +
      ".emb .panel{position:fixed;inset:0;width:100%;max-width:none;height:100%;max-height:none;border-radius:0;box-shadow:none;display:flex}" +
      ".hd{background:" + col + ";color:#fff;padding:12px 14px;display:flex;justify-content:space-between;align-items:center;font-weight:600}" +
      ".x{background:none;border:0;color:#fff;font-size:20px;cursor:pointer}" +
      ".msgs{flex:1;overflow-y:auto;padding:12px;background:#f8fafc;display:flex;flex-direction:column;gap:8px}" +
      ".m{max-width:85%;padding:8px 11px;border-radius:12px;font-size:14px;line-height:1.4;white-space:pre-wrap;word-wrap:break-word}" +
      ".m.bot{background:#fff;border:1px solid #e2e8f0;align-self:flex-start}" +
      ".m.me{background:" + col + ";color:#fff;align-self:flex-end}" +
      ".chips{display:flex;flex-wrap:wrap;gap:6px;align-self:flex-start}" +
      ".chip{border:1px solid " + col + ";color:" + col + ";background:#fff;border-radius:16px;padding:5px 10px;font-size:13px;cursor:pointer}" +
      ".ft{border-top:1px solid #e2e8f0;padding:8px;display:flex;gap:6px;background:#fff}" +
      ".ft input{flex:1;border:1px solid #cbd5e1;border-radius:8px;padding:9px;font-size:14px}" +
      ".send{background:" + col + ";color:#fff;border:0;border-radius:8px;padding:0 14px;cursor:pointer;font-size:14px}" +
      ".again{border:0;background:none;color:" + col + ";font-size:12px;text-decoration:underline;cursor:pointer;padding:4px 10px 8px;text-align:left;display:none}.again.on{display:block}" +
      ".agent{border:0;background:none;color:" + col + ";font-size:12px;text-decoration:underline;cursor:pointer;padding:4px 10px 8px;text-align:left}" +
      ".form{display:flex;flex-direction:column;gap:6px;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:10px;align-self:stretch}" +
      ".form input:not([type=checkbox]){border:1px solid #cbd5e1;border-radius:8px;padding:8px;font-size:14px}.form .hp{position:absolute;left:-9999px;opacity:0}" +
      ".sug{display:none;flex-direction:column;gap:4px;padding:6px 8px 0;background:#fff;border-top:1px solid #e2e8f0}.sug.on{display:flex}.sug button{text-align:left;border:1px solid #e2e8f0;background:#f8fafc;border-radius:8px;padding:7px 9px;font-size:13px;cursor:pointer;color:#0f172a}.sug button:hover{border-color:" + col + "}" +
      ".err{color:#b91c1c;font-size:12px}.form button{background:" + col + ";color:#fff;border:0;border-radius:8px;padding:9px;cursor:pointer;font-size:14px}" +
      // Same values as app/(site)/site.css: brand gradient, ink, corner radius and text size.
      (siteSkin ? ".panel{border-radius:16px;border:1px solid #e2e8f0}.hd{font-weight:800}.hd,.btn,.send,.form button,.m.me{background:linear-gradient(135deg,#1f5fbf,#1f5fbf)}.form button,.send{border-radius:12px;font-weight:700}.m,.ft input,.form input:not([type=checkbox]),.send,.form button{font-size:15px}.ft input,.form input:not([type=checkbox]){border-radius:12px}@media (max-width:600px){.panel{border:0;border-radius:0}}" : "") +
      "</style>" +
      '<div class="' + (embedded ? "emb" : "") + '">' +
      (embedded ? "" : '<button class="btn" aria-label="Open chat">&#128172;</button>') +
      '<div class="panel" role="dialog" aria-label="Chat"><div class="hd"><span>' + esc(cfg.bot_name) + "</span>" +
      (embedded ? "" : '<button class="x" aria-label="Close">&times;</button>') +
      '</div><div class="msgs"></div>' +
      '<button class="agent">Talk to an agent</button><button class="again" type="button">Start a new request</button>' +
      '<div class="sug"></div><form class="ft"><input name="q" placeholder="Type your question..." maxlength="300" autocomplete="off"><button class="send">Send</button></form></div></div>';

    var panel = root.querySelector(".panel"), msgs = root.querySelector(".msgs");
    var input = root.querySelector(".ft input"), agentBtn = root.querySelector(".agent"), againBtn = root.querySelector(".again");
    var started = false, poll = null, lastAt = saved.after || null, seenIds = {};

    // Forget the saved chat in this browser and show "Talk to an agent" again.
    function resetChat() {
      if (poll) { clearInterval(poll); poll = null; }
      saved = {}; lastAt = null; seenIds = {}; persist(); input.placeholder = PH_BOT;
      againBtn.className = "again"; agentBtn.style.display = "";
    }
    var PH_BOT = "Type your question...", PH_AGENT = "Type a message to the agent...";
    function sendToAgent(text) {
      hideSug(); add(text, "me");
      http("POST", "/send", { id: saved.convo, token: saved.token, message: text }).then(function (r) {
        if (r.__status === 404 || r.__status === 409) { resetChat(); add("This chat has ended.", "bot"); return; }
        if (r.ok && r.conversation_id && r.conversation_id !== saved.convo) { // the agent had marked "no response": continues as a new chat
          saved.convo = r.conversation_id; saved.after = null; lastAt = null; seenIds = {}; saved.afterId = null; persist(); return;
        }
        if (!r.ok) add((r.error || "Message not sent. Please try again.") + (r.detail ? " (" + r.detail + ")" : ""), "bot");
      }).catch(function () { add("Message not sent. Please try again.", "bot"); });
    }
    againBtn.onclick = function () { resetChat(); add("OK. Tap 'Talk to an agent' to send a new request.", "bot"); };
    function add(text, who) {
      var d = document.createElement("div");
      d.className = "m " + who; d.textContent = text; msgs.appendChild(d);
      msgs.scrollTop = msgs.scrollHeight; return d;
    }
    function chips(list) {
      if (!list || !list.length) return;
      var old = msgs.querySelectorAll(".chips"); for (var i = 0; i < old.length; i++) old[i].remove();
      var w = document.createElement("div"); w.className = "chips";
      list.forEach(function (q) {
        var b = document.createElement("button"); b.className = "chip"; b.type = "button"; b.textContent = q;
        b.onclick = function () { w.remove(); ask(q); }; w.appendChild(b);
      });
      msgs.appendChild(w); msgs.scrollTop = msgs.scrollHeight;
    }
    function open() {
      panel.classList.add("open");
      if (!started) {
        started = true; add(cfg.greeting, "bot");
        if (!saved.convo && cfg.starter_questions && cfg.starter_questions.length) { add("You can ask things like:", "bot"); chips(cfg.starter_questions); }
        if (saved.convo) { add("Your request was sent. An agent will reply here.", "bot"); watch(); }
      }
      input.focus();
    }
    var btn = root.querySelector(".btn");
    if (btn) btn.onclick = function () { panel.classList.contains("open") ? panel.classList.remove("open") : open(); };
    var closeBtn = root.querySelector(".x");
    if (closeBtn) closeBtn.onclick = function () { panel.classList.remove("open"); };
    if (embedded) open();
    window.CallLeadChat = { open: open, close: function () { panel.classList.remove("open"); } };

    var asked = []; // questions already shown or asked, so suggestions keep moving forward
    function ask(text) {
      hideSug(); asked.push(text); asked = asked.slice(-20);
      add(text, "me");
      var wait = add("...", "bot");
      http("POST", "/ask", { message: text, exclude: asked }).then(function (r) {
        wait.remove();
        if (r.__status === 429) return add(r.error || "Please wait a moment.", "bot");
        if (r.answer) add(r.answer, "bot");
        if (r.suggestions && r.suggestions.length) { if (r.prompt) add(r.prompt, "bot"); chips(r.suggestions); r.suggestions.forEach(function (q) { asked.push(q); }); }
        if (!r.answer) add("Or tap 'Talk to an agent' below to speak to our team.", "bot");
      }).catch(function () { wait.remove(); add("Something went wrong. Please try again.", "bot"); });
    }
    // Typing suggestions: up to 3 matching questions while the visitor types.
    var sug = root.querySelector(".sug"), sugTimer = null, sugSeq = 0;
    function hideSug() { sugSeq++; clearTimeout(sugTimer); sug.className = "sug"; sug.innerHTML = ""; }
    input.addEventListener("input", function () {
      clearTimeout(sugTimer);
      var q = input.value.trim();
      if (q.length < 2 || saved.convo) { hideSug(); return; }
      var mine = ++sugSeq;
      sugTimer = setTimeout(function () {
        http("GET", "/suggest?key=" + encodeURIComponent(key) + "&q=" + encodeURIComponent(q)).then(function (r) {
          if (mine !== sugSeq) return; // an older answer arriving late
          sug.innerHTML = "";
          var list = (r && r.suggestions) || [];
          list.forEach(function (text) {
            var b = document.createElement("button"); b.type = "button"; b.textContent = text;
            b.onmousedown = function (e) { e.preventDefault(); input.value = ""; ask(text); };
            sug.appendChild(b);
          });
          sug.className = list.length ? "sug on" : "sug";
        }).catch(function () {});
      }, 250);
    });
    root.querySelector(".ft").onsubmit = function (e) {
      e.preventDefault();
      var t = input.value.trim(); if (!t) return;
      input.value = ""; if (saved.convo) sendToAgent(t); else ask(t);
    };

    agentBtn.onclick = function () {
      agentBtn.style.display = "none";
      var f = document.createElement("form"); f.className = "form";
      f.innerHTML = "<strong>Your details</strong>" +
        '<input name="name" placeholder="Your name" maxlength="80" required>' +
        '<input name="phone" placeholder="Mobile number" inputmode="tel" maxlength="16" required>' +
        (cfg.ask_email ? '<input name="email" type="email" placeholder="Email (optional)" maxlength="120">' : "") +
        '<label style="font-size:12px"><input type="checkbox" name="consent" required> I agree that my details are used to contact me (' +
        '<a href="' + api.replace("/api/chat/public", "") + '/privacy" target="_blank" rel="noopener">Privacy policy</a>)</label>' +
        '<div class="err"></div><button>Connect me to an agent</button>';
      f.onsubmit = function (e) {
        e.preventDefault();
        var v = function (n) { var el = f.elements[n]; return el ? el.value : ""; };
        var err = f.querySelector(".err"), sub = f.querySelector("button");
        err.textContent = ""; sub.disabled = true;
        http("POST", "/start", { name: v("name"), phone: v("phone"), email: v("email"), consent: f.elements.consent.checked, page_url: location.href }).then(function (r) {
          if (!r.ok) { sub.disabled = false; err.textContent = (r.error || "Could not send. Please try again.") + (r.detail ? " [" + r.detail + "]" : ""); return; }
          f.remove(); add(r.message, "bot");
          saved.convo = r.conversation_id; saved.token = r.token; saved.after = null; saved.at = Date.now(); persist(); watch();
        }).catch(function () { sub.disabled = false; err.textContent = "Network problem. Please try again."; });
      };
      msgs.appendChild(f); msgs.scrollTop = msgs.scrollHeight;
    };

    // Checks for agent replies every 3 seconds once a request has been sent.
    function watch() {
      if (poll || !saved.convo) return;
      agentBtn.style.display = "none"; againBtn.className = "again on"; input.placeholder = PH_AGENT;
      poll = setInterval(function () {
        if (!host.isConnected) { clearInterval(poll); return; } // widget was removed (left the website pages)
        http("GET", "/status?key=" + encodeURIComponent(key) + "&id=" + saved.convo + "&token=" + saved.token + (lastAt ? "&after=" + encodeURIComponent(lastAt) : "")).then(function (r) {
          if (r.__status === 404) { resetChat(); return; }
          (r.messages || []).forEach(function (m) {
            if (m.id && (seenIds[m.id] || m.id === saved.afterId)) return; // the server repeats the newest message on purpose
            if (m.id) seenIds[m.id] = 1;
            add(m.body, "bot"); lastAt = m.created_at || lastAt; saved.after = lastAt; saved.afterId = m.id || saved.afterId; persist();
          });
          if (r.status === "ended" || r.status === "closed") { resetChat(); add("This chat has ended.", "bot"); }
        }).catch(function () {});
      }, 3000);
    }
  }
})();

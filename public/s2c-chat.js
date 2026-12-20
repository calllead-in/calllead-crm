/* Old address of the CallLead chat widget. Websites that already embed it keep working:
   this file just loads /calllead-chat.js with the same settings. New embeds should use calllead-chat.js. */
(function () {
  var me = document.currentScript;
  if (!me || !me.getAttribute("data-key")) return;
  var s = document.createElement("script");
  s.src = new URL("calllead-chat.js", me.src).href;
  ["data-key", "data-api", "data-embedded"].forEach(function (a) {
    if (me.hasAttribute(a)) s.setAttribute(a, me.getAttribute(a));
  });
  s.async = true;
  document.head.appendChild(s);
})();

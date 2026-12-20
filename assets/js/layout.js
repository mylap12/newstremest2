/* Shared header and footer for the schedule pages. */
(function (global) {
  "use strict";

  var root = document.body.getAttribute("data-root") || "";
  var active = document.body.getAttribute("data-active") || "";

  var NAV = [
    { key: "fullschedule", label: "Schedule", href: root + "fullschedule/" },
    { key: "nfl", label: "NFL", href: root + "league/nfl/" },
    { key: "nba", label: "NBA", href: root + "league/nba/" },
    { key: "mlb", label: "MLB", href: root + "league/mlb/" },
    { key: "nhl", label: "NHL", href: root + "league/nhl/" },
    { key: "mma", label: "MMA", href: root + "league/mma/" },
    { key: "boxing", label: "Boxing", href: root + "league/boxing/" },
    { key: "ncaa", label: "NCAA", href: root + "league/ncaa/" },
    { key: "wwe", label: "WWE", href: root + "league/wwe/" }
  ];

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function buildHeader() {
    var header = el("header", "main-toolbar");
    var inner = el("div", "toolbar-inner");
    var left = el("div", "toolbar-left");

    var logo = el("a", "toolbar-logo", "StreamEast");
    logo.href = root || "./";
    left.appendChild(logo);

    var toggle = el("div", "toolbar-toggle", "\u2630");
    toggle.id = "toggleMenu";
    toggle.setAttribute("role", "button");
    toggle.setAttribute("tabindex", "0");
    toggle.setAttribute("aria-label", "Toggle navigation menu");
    toggle.setAttribute("aria-expanded", "false");
    left.appendChild(toggle);

    var nav = el("nav", "toolbar-links");
    nav.id = "toolbarMenu";
    nav.setAttribute("aria-label", "Main navigation");

    NAV.forEach(function (item) {
      var link = el("a", item.className || "", item.label);
      link.href = item.href;
      if (item.key === active) {
        link.className = (link.className ? link.className + " " : "") + "is-active";
        link.setAttribute("aria-current", "page");
      }
      nav.appendChild(link);
    });

    inner.appendChild(left);
    inner.appendChild(nav);
    header.appendChild(inner);

    function setOpen(open) {
      nav.classList.toggle("show", open);
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    }

    toggle.addEventListener("click", function () {
      setOpen(!nav.classList.contains("show"));
    });
    toggle.addEventListener("keydown", function (event) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        setOpen(!nav.classList.contains("show"));
      }
    });
    document.addEventListener("click", function (event) {
      if (!header.contains(event.target)) setOpen(false);
    });

    return header;
  }

  function buildFooter() {
    var footer = el("footer", "site-footer");
    var inner = el("div", "site-footer-inner");

    inner.appendChild(el("p", "footer-copy", "\u00A9 2026 StreamEast. All rights reserved."));

    var links = el("p", "footer-links");
    [
      { label: "StreamEast", href: root || "./" },
      { label: "Full Schedule", href: root + "fullschedule/" },
      { label: "Privacy", href: root + "privacy/" },
      { label: "DMCA", href: root + "dmca/" },
      { label: "Contact", href: root + "contact/" }
    ].forEach(function (item) {
      var link = el("a", "", item.label);
      link.href = item.href;
      links.appendChild(link);
    });
    inner.appendChild(links);

    inner.appendChild(el("p", "footer-note", "Powered by StreamEast \u2014 stream your favorite sports live."));
    inner.appendChild(
      el(
        "p",
        "footer-disclaimer",
        "StreamEast does not host any video. Watch buttons open third-party sites in a new tab."
      )
    );

    footer.appendChild(inner);
    return footer;
  }

  var mount = document.getElementById("site-header");
  if (mount) {
    mount.replaceWith(buildHeader());
  } else {
    document.body.insertBefore(buildHeader(), document.body.firstChild);
  }

  var footerMount = document.getElementById("site-footer");
  if (footerMount) {
    footerMount.replaceWith(buildFooter());
  } else {
    document.body.appendChild(buildFooter());
  }
})(window);

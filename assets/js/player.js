/* Player page — loads the selected match and resolves its playable streams. */
(function (global) {
  "use strict";

  var cfg = global.MS_CONFIG;
  var fmt = global.MSFormat;

  var DEFAULT_REFERRER_POLICY = "no-referrer-when-downgrade";
  var OVERLAY_TIMEOUT = 12000;

  var CATEGORY_LOGOS = {
    "american-football": "nfl.png",
    "basketball": "nba.png",
    "football": "soccer.png",
    "baseball": "mlb.png",
    "hockey": "nhl.png",
    "motor-sports": "f1.png",
    "fight": "mmax.png"
  };

  var content = document.getElementById("player-content");
  var root = document.body.getAttribute("data-root") || "";

  var state = {
    matchId: "",
    match: null,
    streams: [],
    activeIndex: -1,
    resolving: false,
    frame: null,
    stageEl: null,
    serversEl: null,
    overlayEl: null,
    overlayTimer: null,
    statusBadge: null,
    statusText: null,
    ticker: null
  };

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function text(value) {
    return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  }

  function clearNode(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function applyCommunityLinks() {
    var telegram = document.getElementById("help-telegram");
    var discord = document.getElementById("help-discord");
    if (telegram && cfg.community && cfg.community.telegram) telegram.href = cfg.community.telegram;
    if (discord && cfg.community && cfg.community.discord) discord.href = cfg.community.discord;
  }

  /* ---------- Page states ---------- */

  function renderLoading(message) {
    var card = el("div", "player-state-card");
    var spinner = el("div", "player-spinner player-state-spinner");
    spinner.setAttribute("aria-hidden", "true");
    card.appendChild(spinner);
    card.appendChild(el("p", "player-state-text", message || "Loading match\u2026"));
    content.replaceChildren(card);
  }

  function renderMessage(options) {
    var card = el("div", "player-state-card");
    card.appendChild(el("div", "player-state-icon", options.icon || "!"));
    card.appendChild(el("h1", "player-state-title", options.title));
    card.appendChild(el("p", "player-state-text", options.message));

    var actions = (options.actions || []).slice();
    if (actions.length) {
      var row = el("div", "player-state-actions");
      actions.forEach(function (action) {
        var cls = "player-btn " + (action.primary ? "player-btn--primary" : "player-btn--secondary");
        var node;
        if (action.href) {
          node = el("a", cls, action.label);
          node.href = action.href;
        } else {
          node = el("button", cls, action.label);
          node.type = "button";
          if (action.onClick) node.addEventListener("click", action.onClick);
        }
        row.appendChild(node);
      });
      card.appendChild(row);
    }

    content.replaceChildren(card);
  }

  /* ---------- Match header and status ---------- */

  function categoryLogo(match) {
    return root + cfg.imgPath + (CATEGORY_LOGOS[match.category] || cfg.defaultLogo);
  }

  function countdown(ms) {
    var total = Math.max(0, Math.floor(ms / 1000));
    var days = Math.floor(total / 86400);
    total -= days * 86400;
    var hours = Math.floor(total / 3600);
    total -= hours * 3600;
    var minutes = Math.floor(total / 60);
    var seconds = total - minutes * 60;

    var parts = [];
    if (days) parts.push(days + "d");
    if (days || hours) parts.push(hours + "h");
    if (days || hours || minutes) parts.push(minutes + "m");
    parts.push(fmt.pad(seconds) + "s");
    return parts.join(" ");
  }

  function updateStatus() {
    var match = state.match;
    if (!match || !state.statusBadge || !state.statusText) return;

    var now = Date.now();
    var status = fmt.status(match, now);
    var extra = "";

    state.statusBadge.className = "player-badge player-badge--" + status;

    if (status === "live") {
      state.statusBadge.textContent = "LIVE";
      if (fmt.hasScore(match)) {
        extra = "Score " + match.score.home + " - " + match.score.away;
        if (match.score.clock) extra += " \u00B7 " + match.score.clock;
      } else {
        extra = "In progress";
      }
    } else if (status === "finished") {
      state.statusBadge.textContent = "FINAL";
      extra = fmt.hasScore(match) ? "Final score " + fmt.scoreLine(match) : "This event has ended";
    } else {
      state.statusBadge.textContent = "UPCOMING";
      extra = "Starts in " + countdown(match.startTime - now);
    }

    state.statusText.textContent = extra;
  }

  function renderMatchShell(match) {
    clearNode(content);

    content.appendChild(el("h1", "player-title", match.title));

    var meta = el("div", "player-meta");

    var logo = el("img", "player-league-logo");
    logo.src = match.leagueLogo || categoryLogo(match);
    logo.alt = "";
    logo.width = 30;
    logo.height = 30;
    logo.addEventListener("error", function () {
      var fallback = categoryLogo(match);
      if (logo.getAttribute("src") !== fallback) {
        logo.src = fallback;
      } else {
        logo.style.display = "none";
      }
    });
    meta.appendChild(logo);

    meta.appendChild(el("span", "player-league-name", match.leagueName || cfg.sportLabel(match) || "Other"));
    meta.appendChild(el("span", "player-meta-dot", "\u00B7"));
    meta.appendChild(
      el(
        "span",
        "player-meta-date",
        fmt.dayLong(match.startTime) + " \u00B7 " + fmt.timeWithZone(match.startTime)
      )
    );
    content.appendChild(meta);

    var statusRow = el("div", "player-status-row");
    state.statusBadge = el("span", "player-badge");
    state.statusText = el("span", "player-status-text");
    statusRow.appendChild(state.statusBadge);
    statusRow.appendChild(state.statusText);
    content.appendChild(statusRow);

    state.serversEl = el("div", "player-servers");
    state.serversEl.setAttribute("role", "group");
    state.serversEl.setAttribute("aria-label", "Stream servers");
    state.serversEl.hidden = true;
    content.appendChild(state.serversEl);

    state.stageEl = el("div", "player-stage");

    state.overlayEl = el("div", "player-overlay");
    state.overlayEl.setAttribute("aria-live", "polite");
    state.stageEl.appendChild(state.overlayEl);
    content.appendChild(state.stageEl);

    var note = el("div", "player-note");
    note.appendChild(el("span", "", "If the stream isn't working, try another server or reload the player."));
    var reload = el("button", "player-reload-btn", "Reload player");
    reload.type = "button";
    reload.addEventListener("click", function () {
      if (state.activeIndex >= 0) loadStream(state.activeIndex, true);
    });
    note.appendChild(reload);
    content.appendChild(note);

    updateStatus();
    if (!state.ticker) {
      state.ticker = global.setInterval(updateStatus, 1000);
    }
  }

  /* ---------- Player overlay, servers and iframe ---------- */

  function clearOverlayTimer() {
    if (state.overlayTimer) {
      global.clearTimeout(state.overlayTimer);
      state.overlayTimer = null;
    }
  }

  function showOverlaySpinner(message) {
    var overlay = state.overlayEl;
    if (!overlay) return;

    clearOverlayTimer();
    clearNode(overlay);
    overlay.className = "player-overlay";

    var spinner = el("div", "player-spinner");
    spinner.setAttribute("aria-hidden", "true");
    overlay.appendChild(spinner);
    overlay.appendChild(el("p", "player-overlay-text", message || "Loading stream\u2026"));

    state.overlayTimer = global.setTimeout(hideOverlay, OVERLAY_TIMEOUT);
  }

  function hideOverlay() {
    clearOverlayTimer();
    if (state.overlayEl) state.overlayEl.classList.add("is-hidden");
  }

  function showOverlayMessage(title, message, actionLabel, onAction) {
    var overlay = state.overlayEl;
    if (!overlay) return;

    clearOverlayTimer();
    clearNode(overlay);
    overlay.className = "player-overlay is-message";
    overlay.appendChild(el("p", "player-overlay-title", title));
    overlay.appendChild(el("p", "player-overlay-text", message));

    if (actionLabel && onAction) {
      var button = el("button", "player-btn player-btn--primary", actionLabel);
      button.type = "button";
      button.addEventListener("click", onAction);
      overlay.appendChild(button);
    }
  }

  function ensureFrame() {
    if (state.frame) return state.frame;

    var frame = document.createElement("iframe");
    frame.className = "player-frame";
    frame.id = "player-frame";
    frame.title = "Live stream player";
    frame.setAttribute("allowfullscreen", "");
    frame.setAttribute("allow", "autoplay; fullscreen; encrypted-media; picture-in-picture");
    frame.setAttribute("frameborder", "0");
    frame.setAttribute("referrerpolicy", DEFAULT_REFERRER_POLICY);

    frame.addEventListener("load", function () {
      var src = frame.getAttribute("src");
      if (src && src !== "about:blank") hideOverlay();
    });

    if (state.stageEl) {
      state.stageEl.insertBefore(frame, state.overlayEl);
    }
    state.frame = frame;
    return frame;
  }

  function serverLabel(stream, index) {
    return "Server " + (index + 1);
  }

  function syncServerButtons() {
    if (!state.serversEl) return;
    Array.prototype.slice.call(state.serversEl.querySelectorAll("button")).forEach(function (button, index) {
      var active = index === state.activeIndex;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  function loadStream(index, forceReload) {
    var stream = state.streams[index];
    if (!stream) return;

    state.activeIndex = index;
    syncServerButtons();

    var frame = ensureFrame();
    showOverlaySpinner("Loading " + serverLabel(stream, index) + "\u2026");
    frame.setAttribute("referrerpolicy", stream.referrerPolicy || DEFAULT_REFERRER_POLICY);

    if (forceReload) {
      frame.src = "about:blank";
      global.setTimeout(function () {
        frame.src = stream.url;
      }, 40);
    } else {
      frame.src = stream.url;
    }
  }

  function renderServers() {
    if (!state.serversEl) return;

    clearNode(state.serversEl);
    state.serversEl.hidden = !state.streams.length;

    state.streams.forEach(function (stream, index) {
      var button = el("button", "player-server-btn", serverLabel(stream, index));
      button.type = "button";
      button.setAttribute("aria-pressed", "false");

      if (stream.quality) {
        button.appendChild(el("span", "player-server-quality", stream.quality));
      }
      if (stream.provider) {
        button.title = stream.provider + (stream.quality ? " " + stream.quality : "");
      }

      button.addEventListener("click", function () {
        loadStream(index);
      });
      state.serversEl.appendChild(button);
    });
  }

  /* ---------- Stream resolution ---------- */

  function extractStreams(data) {
    if (!data) return [];
    if (Array.isArray(data)) return data;
    if (Array.isArray(data.streams) && data.streams.length) return data.streams;

    var list = [];
    if (Array.isArray(data.mainStreams)) list = list.concat(data.mainStreams);
    if (Array.isArray(data.extraStreams)) list = list.concat(data.extraStreams);
    return list;
  }

  function toStream(raw) {
    if (!raw || typeof raw !== "object") return null;

    var url = text(raw.embedUrl);
    if (!url) return null;

    return {
      url: url,
      key: url,
      quality: text(raw.quality) || (raw.hd ? "HD" : ""),
      provider: text(raw.displayLabel) || text(raw.sourceName) || text(raw.language) || "",
      referrerPolicy: text(raw.referrerPolicy) || DEFAULT_REFERRER_POLICY
    };
  }

  function streamOrigins() {
    var origins = [cfg.apiOrigin];
    if (cfg.apiFallbackOrigin && cfg.apiFallbackOrigin !== cfg.apiOrigin) {
      origins.push(cfg.apiFallbackOrigin);
    }
    return origins;
  }

  function fetchSourceStreams(source) {
    if (!source || !source.source || !source.id) return Promise.resolve([]);

    var origins = streamOrigins();
    var index = 0;

    function attempt() {
      if (index >= origins.length) return Promise.resolve([]);

      var origin = origins[index++];
      var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      var timer = controller
        ? global.setTimeout(function () {
            controller.abort();
          }, cfg.requestTimeout || 8000)
        : null;

      var url =
        origin.replace(/\/$/, "") +
        "/api/stream/" +
        encodeURIComponent(source.source) +
        "/" +
        encodeURIComponent(source.id);

      return global
        .fetch(url, {
          method: "GET",
          mode: "cors",
          cache: "no-store",
          headers: { Accept: "application/json" },
          signal: controller ? controller.signal : undefined
        })
        .then(function (res) {
          if (!res.ok) throw new Error("Stream feed returned HTTP " + res.status);
          return res.json();
        })
        .then(function (data) {
          return extractStreams(data).map(toStream).filter(Boolean);
        })
        .catch(function () {
          if (timer) {
            global.clearTimeout(timer);
            timer = null;
          }
          return attempt();
        })
        .finally(function () {
          if (timer) global.clearTimeout(timer);
        });
    }

    return attempt();
  }

  function fallbackStream(source) {
    if (!source || !source.embedUrl) return null;
    return {
      url: source.embedUrl,
      key: source.embedUrl,
      quality: source.quality || (source.hd ? "HD" : ""),
      provider: source.name || "",
      referrerPolicy: source.referrerPolicy || DEFAULT_REFERRER_POLICY
    };
  }

  function resolveStreams(match) {
    var sources = (Array.isArray(match.sources) ? match.sources : [])
      .slice()
      .sort(function (a, b) {
        return (a.streamNo || 0) - (b.streamNo || 0);
      });

    return Promise.all(
      sources.map(function (source) {
        return fetchSourceStreams(source)
          .then(function (list) {
            if (list.length) return list;
            var fallback = fallbackStream(source);
            return fallback ? [fallback] : [];
          })
          .catch(function () {
            var fallback = fallbackStream(source);
            return fallback ? [fallback] : [];
          });
      })
    ).then(function (groups) {
      var streams = [];
      var seen = Object.create(null);

      groups.forEach(function (group) {
        group.forEach(function (stream) {
          if (!stream || !stream.url || seen[stream.key]) return;
          seen[stream.key] = true;
          streams.push(stream);
        });
      });

      return streams;
    });
  }

  function loadStreams() {
    if (state.resolving || !state.match) return;

    state.resolving = true;
    state.streams = [];
    state.activeIndex = -1;

    if (state.serversEl) {
      state.serversEl.hidden = true;
      clearNode(state.serversEl);
    }
    if (state.frame) {
      state.frame.src = "about:blank";
    }
    showOverlaySpinner("Finding working servers\u2026");

    resolveStreams(state.match)
      .then(function (streams) {
        state.resolving = false;
        state.streams = streams;

        if (!streams.length) {
          showOverlayMessage(
            "No working servers yet",
            "Streams are usually added shortly before the event starts. Please try again in a moment.",
            "Try again",
            loadStreams
          );
          return;
        }

        renderServers();
        loadStream(0);
      })
      .catch(function () {
        state.resolving = false;
        showOverlayMessage("Could not load streams", "Check your connection and try again.", "Try again", loadStreams);
      });
  }

  /* ---------- Entry point ---------- */

  function scheduleButton() {
    return { label: "View schedule", href: root + "fullschedule/" };
  }

  function loadMatch(force) {
    renderLoading("Loading match\u2026");

    global.MSApi.getMatches({ force: !!force })
      .then(function (result) {
        var match = null;
        for (var i = 0; i < result.matches.length; i++) {
          if (result.matches[i].id === state.matchId) {
            match = result.matches[i];
            break;
          }
        }

        if (!match) {
          renderMessage({
            icon: "?",
            title: "Match not found",
            message:
              "This match is no longer listed or the link is incorrect. Browse the schedule to find live and upcoming games.",
            actions: [
              { label: "View schedule", href: root + "fullschedule/", primary: true }
            ]
          });
          return;
        }

        state.match = match;
        document.title = match.title + " | " + cfg.siteName;
        renderMatchShell(match);
        loadStreams();
      })
      .catch(function () {
        renderMessage({
          icon: "!",
          title: "Could not load the match",
          message: "The schedule feed could not be reached. Check your connection and try again.",
          actions: [
            {
              label: "Try again",
              primary: true,
              onClick: function () {
                loadMatch(true);
              }
            },
            scheduleButton()
          ]
        });
      });
  }

  function init() {
    applyCommunityLinks();

    var params = new URLSearchParams(global.location.search);
    state.matchId = (params.get("id") || "").trim();

    if (!state.matchId) {
      renderMessage({
        icon: "!",
        title: "No match selected",
        message: "Open any match from the schedule to start watching.",
        actions: [{ label: "Browse schedule", href: root + "fullschedule/", primary: true }]
      });
      return;
    }

    loadMatch(false);
  }

  init();
})(window);

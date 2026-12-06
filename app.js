(function () {
  "use strict";
  window.__appLoaded = true;

  var BUILD = "v14";                   // keep in step with VERSION in sw.js
  var KEYS = {
    callout: "swatCallout.v1",
    roster: "swatRoster.v1",
    history: "swatHistory.v1"
  };
  var STALE_MS = 8 * 60 * 60 * 1000;   // warn when callout selections are older than 8 hours
  var ARM_MS = 4000;                    // destructive buttons need a second tap within 4 seconds
  var UNDO_MS = 15000;                  // undo is offered for 15 seconds
  var HISTORY_MAX = 50;
  var PREVIEW = !!window.CALLOUT_PREVIEW;
  var TEAMS = ["command", "blue", "red"];
  var TEAM_LABEL = { command: "Command", blue: "Blue Team", red: "Red Team" };
  var STATUS = {
    responding: { label: "Responding", icon: "✓" },
    delayed: { label: "Delayed", icon: "◷" },
    unavailable: { label: "Unavailable", icon: "✕" }
  };
  // "Delayed" = responding but late. It counts toward Confirmed responding.
  function coming(st) { return st === "responding" || st === "delayed"; }

  var storageOk = testStorage();
  var roster = loadRoster();
  var state = loadCallout();
  var history = loadHistory();
  var query = { callout: "" };

  /* ================= storage ================= */

  function testStorage() {
    try { localStorage.setItem("swat.test", "1"); localStorage.removeItem("swat.test"); return true; }
    catch (e) { return false; }
  }
  function readJSON(key) {
    try { var s = JSON.parse(localStorage.getItem(key)); return s && typeof s === "object" ? s : null; }
    catch (e) { return null; }
  }
  function writeJSON(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); storageOk = true; }
    catch (e) { storageOk = false; }
  }
  function num(v) { return typeof v === "number" ? v : null; }
  function str(v) { return typeof v === "string" ? v.trim() : ""; }

  function defaultMembers() {
    var R = window.ROSTER || {};
    var out = [];
    TEAMS.forEach(function (t) {
      (R[t] || []).forEach(function (m) { out.push({ id: m.id, name: m.name, unit: m.unit || "", role: m.role || "", team: t }); });
    });
    return out;
  }

  function cleanMembers(list) {
    var seen = {};
    return (Array.isArray(list) ? list : []).filter(function (m) {
      if (!m || !str(m.id) || !str(m.name) || seen[m.id] || TEAMS.indexOf(m.team) < 0) return false;
      seen[m.id] = 1;
      return true;
    }).map(function (m) { return { id: str(m.id), name: str(m.name), unit: str(m.unit), role: str(m.role), team: m.team }; });
  }

  function loadRoster() {
    var s = readJSON(KEYS.roster);
    if (s && Array.isArray(s.members)) {
      var members = cleanMembers(s.members), fixed = false;
      // 2026-12-06: Fritzel (D-7) and Sohm (D-4) are Operators. Fill in the role on device copies that still have it blank.
      members.forEach(function (m) { if ((m.id === "r11" || m.id === "r12") && !m.role) { m.role = "Operator"; fixed = true; } });
      if (fixed) writeJSON(KEYS.roster, { members: members, updated: num(s.updated) });
      return { members: members, edited: true, updated: num(s.updated) };
    }
    return { members: defaultMembers(), edited: false, updated: null };
  }

  function cleanStatus(obj) {
    var out = {};
    if (obj && typeof obj === "object") Object.keys(obj).forEach(function (k) { if (STATUS[obj[k]]) out[k] = obj[k]; });
    return out;
  }

  function cleanEvents(list) {
    return (Array.isArray(list) ? list : []).filter(function (e) {
      return e && typeof e.t === "number" && typeof e.id === "string";
    }).map(function (e) {
      return { t: e.t, id: e.id, name: str(e.name), from: STATUS[e.from] ? e.from : null, to: STATUS[e.to] ? e.to : null };
    });
  }

  function blankCallout(mode, rosterKey) {
    return { mode: mode || "callout", roster: rosterKey || "blue", status: {}, events: [], started: null, updated: null, staleAck: null };
  }

  function loadCallout() {
    var s = readJSON(KEYS.callout);
    if (!s) return blankCallout();
    return {
      mode: ["callout", "log", "roster"].indexOf(s.mode) >= 0 ? s.mode : "callout",
      roster: ["blue", "red", "full"].indexOf(s.roster) >= 0 ? s.roster : "blue",
      status: cleanStatus(s.status),
      events: cleanEvents(s.events),
      started: num(s.started),
      updated: num(s.updated),
      staleAck: num(s.staleAck)
    };
  }

  function cleanHistory(list) {
    return (Array.isArray(list) ? list : []).filter(function (h) {
      return h && typeof h.id === "string" && typeof h.ended === "number";
    }).map(function (h) {
      return {
        id: h.id, started: num(h.started), ended: h.ended,
        members: cleanMembers(h.members), status: cleanStatus(h.status), events: cleanEvents(h.events)
      };
    }).slice(0, HISTORY_MAX);
  }

  function loadHistory() {
    var s = readJSON(KEYS.history);
    return { items: cleanHistory(s && s.items) };
  }

  function saveRoster() { roster.edited = true; roster.updated = Date.now(); writeJSON(KEYS.roster, { members: roster.members, updated: roster.updated }); }
  function saveCallout() { writeJSON(KEYS.callout, state); }
  function saveHistory() { writeJSON(KEYS.history, history); }

  // Keep two open copies in step.
  window.addEventListener("storage", function (e) {
    if (e.key === KEYS.callout) state = loadCallout();
    else if (e.key === KEYS.roster) roster = loadRoster();
    else if (e.key === KEYS.history) history = loadHistory();
    else return;
    render();
  });

  /* ================= roster helpers ================= */

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function button(cls, text, onClick) {
    var b = el("button", cls, text);
    b.type = "button";
    if (onClick) b.addEventListener("click", onClick);
    return b;
  }

  function teamOf(members, t) { return members.filter(function (m) { return m.team === t; }); }

  function commandLabel(list) {
    return list.length === 1 && /sergeant/i.test(list[0].role) ? "Team Sergeant" : "Command";
  }

  // Sections for a roster tab, from a given member list (live or saved).
  function sectionsFor(key, members) {
    var cmd = teamOf(members, "command");
    var blue = { label: "Blue Team", cls: "blue", members: teamOf(members, "blue") };
    var red = { label: "Red Team", cls: "red", members: teamOf(members, "red") };
    if (key === "blue") return [blue];
    if (key === "red") return [red];
    var out = [];
    if (cmd.length) out.push({ label: commandLabel(cmd), cls: "command", members: cmd });
    return out.concat([blue, red]);
  }
  var TITLES = { blue: "Blue Team", red: "Red Team", full: "Full SWAT Team" };

  function flat(sections) { var out = []; sections.forEach(function (s) { out = out.concat(s.members); }); return out; }
  function byId(id) { for (var i = 0; i < roster.members.length; i++) if (roster.members[i].id === id) return roster.members[i]; return null; }

  function matches(m, q) {
    if (!q) return true;
    return (m.name + " " + m.unit + " " + m.role).toLowerCase().indexOf(q) >= 0;
  }

  function anySelections() { return Object.keys(state.status).length > 0; }

  function fmtTime(t) {
    var d = new Date(t);
    return d.toLocaleDateString([], { weekday: "short", month: "numeric", day: "numeric" }) + " " +
      d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  function fmtClock(t) { return new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); }

  // Export order: Team Sergeant, then Team Leaders, then Assistant Team Leaders,
  // then everyone else in roster order. Shows who the TLs are over the ATLs.
  function leadRank(m) {
    var r = (m.role || "").toLowerCase();
    return r === "team sergeant" ? 0 : r === "team leader" ? 1 : r === "assistant team leader" ? 2 : 3;
  }
  function leadOrder(list) {
    return list.map(function (m, i) { return { m: m, i: i }; })
      .sort(function (a, b) { return (leadRank(a.m) - leadRank(b.m)) || (a.i - b.i); })
      .map(function (x) { return x.m; });
  }

  // Used in share texts, e.g. "Sgt. Matt Barth (D-14, Team Leader)".
  function label(m) {
    var extra = [m.unit, m.role].filter(Boolean).join(", ");
    return m.name + (extra ? " (" + extra + ")" : "");
  }


  function groupHead(text, countText) {
    var head = el("h3", "group-head", text);
    head.appendChild(el("span", "group-count", countText));
    return head;
  }
  function memberInfo(m) {
    var info = el("div", "info");
    info.appendChild(el("div", "name", m.name));
    info.appendChild(el("div", "sub", [m.unit, m.role].filter(Boolean).join(" · ")));
    return info;
  }

  /* ================= role groups (for "Share by role") ================= */

  var ROLE_GROUPS = [
    { label: "Leadership", test: /sergeant|team leader|^tl$|^atl$|commander/i },
    { label: "Operators", test: /operator/i },
    { label: "Breachers", test: /breach/i },
    { label: "Snipers", test: /sniper/i },
    { label: "K9", test: /k9|k-9|canine/i },
    { label: "Medics", test: /medic/i }
  ];
  function roleGroup(m) {
    // A specialty in the role wins over a leadership title, e.g. "Sniper ATL" -> Snipers.
    var order = [1, 2, 3, 4, 5, 0];
    for (var i = 0; i < order.length; i++) if (ROLE_GROUPS[order[i]].test.test(m.role)) return ROLE_GROUPS[order[i]].label;
    return "No role listed";
  }

  /* ================= render ================= */

  function render() {
    var mode = state.mode;
    ["callout", "log", "roster"].forEach(function (k) {
      $("mode-" + k).setAttribute("aria-selected", String(mode === k));
      $("view-" + k).hidden = mode !== k;
    });
    $("roster-tabs").hidden = mode !== "callout";
    $("storage-warn").hidden = storageOk;
    if (mode === "callout") renderCallout();
    else if (mode === "log") renderLog();
    else renderRoster();
  }

  function renderCallout() {
    var secs = sectionsFor(state.roster, roster.members);
    var members = flat(secs);
    var q = query.callout;

    ["blue", "red", "full"].forEach(function (k) { $("tab-" + k).setAttribute("aria-selected", String(state.roster === k)); });
    $("roster-title").textContent = TITLES[state.roster];
    $("roster-size").textContent = members.length + " members";
    $("share").textContent = "Share " + TITLES[state.roster] + " status";

    var list = $("list");
    list.textContent = "";
    var shown = 0;
    secs.forEach(function (sec) {
      var vis = sec.members.filter(function (m) { return matches(m, q); });
      if (!vis.length && (q || !sec.members.length)) return;
      var wrap = el("section", "group " + sec.cls);
      var r = sec.members.filter(function (m) { return coming(state.status[m.id]); }).length;
      wrap.appendChild(groupHead(sec.label.toUpperCase(), r + " / " + sec.members.length + " responding"));
      vis.forEach(function (m) {
        shown++;
        var st = state.status[m.id] || "";
        var card = el("div", "member" + (st ? " is-" + st : ""));
        var row = el("div", "row");
        row.appendChild(memberInfo(m));
        row.appendChild(el("span", "state", st ? STATUS[st].icon + " " + STATUS[st].label.toUpperCase() : "UNCONFIRMED"));
        card.appendChild(row);
        var btns = el("div", "btns");
        Object.keys(STATUS).forEach(function (k) {
          var b = button("opt " + k, STATUS[k].icon + " " + STATUS[k].label, function () { setStatus(m.id, k); });
          b.setAttribute("aria-pressed", String(st === k));
          b.setAttribute("aria-label", STATUS[k].label + ": " + m.name);
          btns.appendChild(b);
        });
        card.appendChild(btns);
        wrap.appendChild(card);
      });
      list.appendChild(wrap);
    });
    if (q && !shown) list.appendChild(el("p", "muted empty", "No members match “" + q + "”."));

    var c = counts(members, state.status);
    $("count-responding").textContent = c.resp;
    $("count-total").textContent = c.total;
    $("count-delayed").textContent = c.del;
    $("count-unavailable").textContent = c.unav;
    $("count-unconfirmed").textContent = c.unconf;
    $("bar-fill").style.width = (c.total ? (c.resp / c.total) * 100 : 0) + "%";

    $("started").textContent = state.started && anySelections() ? "Callout started " + fmtTime(state.started) + " (first selection)" : "";
    $("saved-note").textContent = state.updated ? "Last change saved on this device: " + fmtTime(state.updated) : "";

    var stale = anySelections() && state.updated && (Date.now() - state.updated > STALE_MS) && state.staleAck !== state.updated;
    $("stale").hidden = !stale;
    if (stale) $("stale-text").textContent = "These selections are from " + fmtTime(state.updated) + ". Is this a new callout?";
  }

  function counts(members, status) {
    var c = { resp: 0, del: 0, unav: 0, total: members.length };
    members.forEach(function (m) {
      var st = status[m.id];
      if (coming(st)) c.resp++;
      if (st === "delayed") c.del++;
      if (st === "unavailable") c.unav++;
    });
    c.unconf = c.total - c.resp - c.unav;
    return c;
  }

  function eventText(e, members) {
    var m = null;
    for (var i = 0; i < members.length; i++) if (members[i].id === e.id) m = members[i];
    var who = m ? m.name : (e.name || "Removed member");
    var what = e.to ? STATUS[e.to].label : "cleared" + (e.from ? " (was " + STATUS[e.from].label + ")" : "");
    return { who: who, what: what };
  }

  function eventList(events, members) {
    var ul = el("ol", "log");
    if (!events.length) { ul.appendChild(el("li", "muted", "No status changes recorded.")); return ul; }
    events.slice().reverse().forEach(function (e) {
      var t = eventText(e, members);
      var li = el("li", e.to ? "ev-" + e.to : "ev-clear");
      li.appendChild(el("span", "ev-time", fmtClock(e.t)));
      li.appendChild(el("span", "ev-who", t.who));
      li.appendChild(el("span", "ev-what", t.what));
      ul.appendChild(li);
    });
    return ul;
  }

  function renderLog() {
    var all = flat(sectionsFor("full", roster.members));
    var c = counts(all, state.status);
    $("log-current-count").textContent = c.resp + " / " + c.total + " responding";
    var cur = $("log-current");
    cur.textContent = "";
    if (state.started && anySelections()) cur.appendChild(el("p", "muted small", "Started " + fmtTime(state.started)));
    cur.appendChild(eventList(state.events, roster.members));

    var box = $("history");
    box.textContent = "";
    if (!history.items.length) { box.appendChild(el("p", "muted empty", "No saved callouts yet. Use End callout to save one.")); return; }
    history.items.forEach(function (h) {
      var hm = h.members.length ? h.members : roster.members;
      var hc = counts(flat(sectionsFor("full", hm)), h.status);
      var d = el("details", "panel hist");
      var sum = el("summary", null);
      sum.appendChild(el("span", "hist-date", fmtTime(h.started || h.ended)));
      sum.appendChild(el("span", "hist-count", hc.resp + "/" + hc.total + " responding"));
      d.appendChild(sum);
      d.appendChild(el("p", "muted small",
        "Ended " + fmtTime(h.ended) + ". Delayed " + hc.del + ", unavailable " + hc.unav + ", unconfirmed " + hc.unconf + "."));
      d.appendChild(eventList(h.events, hm));
      var row = el("div", "form-btns");
      row.appendChild(button("secondary", "Share record", function () {
        shareOrShow(buildRecordText(h), "history-text", "history-note");
      }));
      var del = button("reset", "Delete", null);
      armedButton(del, "Delete", "Tap again to delete", function () { deleteHistory(h.id); });
      row.appendChild(del);
      d.appendChild(row);
      box.appendChild(d);
    });
  }

  var editingId = null;

  function renderRoster() {
    var all = roster.members;
    $("r-size").textContent = all.length + " members";
    $("r-source").textContent = roster.edited
      ? "Edited on this device" + (roster.updated ? " (last change " + fmtTime(roster.updated) + ")" : "") + ". Changes to roster.js on GitHub do not replace it unless you load the app file below."
      : "Using the roster from the app file (roster.js). Editing here saves your own copy on this device.";

    var roles = {};
    all.forEach(function (m) { if (m.role) roles[m.role] = 1; });
    var dl = $("role-list");
    dl.textContent = "";
    Object.keys(roles).sort().forEach(function (r) { var o = el("option"); o.value = r; dl.appendChild(o); });

    var list = $("r-list");
    list.textContent = "";
    TEAMS.forEach(function (t) {
      var ms = teamOf(all, t);
      var wrap = el("section", "group " + (t === "command" ? "command" : t));
      wrap.appendChild(groupHead((t === "command" ? commandLabel(ms) : TEAM_LABEL[t]).toUpperCase(), ms.length + (ms.length === 1 ? " member" : " members")));
      if (!ms.length) wrap.appendChild(el("p", "muted small", "None"));
      ms.forEach(function (m) {
        var card = el("div", "member row-edit");
        card.appendChild(memberInfo(m));
        card.appendChild(button("secondary small-btn", "Edit", function () { openForm(m.id); }));
        wrap.appendChild(card);
      });
      list.appendChild(wrap);
    });
  }

  /* ================= callout actions ================= */

  function setStatus(id, value) {
    var prev = state.status[id] || null;
    var next = prev === value ? null : value;     // tap again to clear
    if (next) state.status[id] = next; else delete state.status[id];
    var now = Date.now();
    var m = byId(id);
    state.events.push({ t: now, id: id, name: m ? m.name : "", from: prev, to: next });
    if (!state.started || !anySelections()) state.started = anySelections() ? now : null;
    state.updated = now;
    saveCallout();
    render();
  }

  function endCallout() {
    var backupState = JSON.parse(JSON.stringify(state));
    var saved = null;
    if (anySelections() || state.events.length) {
      saved = {
        id: "h" + Date.now(),
        started: state.started || (state.events[0] && state.events[0].t) || Date.now(),
        ended: Date.now(),
        members: JSON.parse(JSON.stringify(roster.members)),
        status: JSON.parse(JSON.stringify(state.status)),
        events: JSON.parse(JSON.stringify(state.events))
      };
      history.items.unshift(saved);
      history.items = history.items.slice(0, HISTORY_MAX);
      saveHistory();
    }
    state = blankCallout(state.mode, state.roster);
    saveCallout();
    render();
    hideShareText("share-text");
    offerUndo("reset-note", saved ? "Callout ended and saved to the Log." : "Nothing to save. Selections cleared.", function () {
      state = backupState;
      if (saved) { history.items = history.items.filter(function (h) { return h.id !== saved.id; }); saveHistory(); }
      saveCallout();
      render();
    });
    window.scrollTo(0, 0);
  }

  function deleteHistory(id) {
    var idx = -1;
    history.items.forEach(function (h, i) { if (h.id === id) idx = i; });
    if (idx < 0) return;
    var removed = history.items.splice(idx, 1)[0];
    saveHistory();
    render();
    offerUndo("history-note", "Saved callout deleted.", function () {
      history.items.splice(idx, 0, removed);
      saveHistory();
      render();
    });
  }

  /* ================= roster actions ================= */

  function openForm(id) {
    editingId = id;
    var m = id ? byId(id) : null;
    $("r-form-title").textContent = m ? "Edit member" : "Add member";
    $("f-name").value = m ? m.name : "";
    $("f-unit").value = m ? m.unit : "";
    $("f-role").value = m ? m.role : "";
    $("f-team").value = m ? m.team : "blue";
    $("f-error").textContent = "";
    $("f-delete").hidden = !m;
    $("r-form").hidden = false;
    $("r-form").scrollIntoView({ block: "start" });
    window.scrollBy(0, -130);
  }

  function closeForm() { editingId = null; $("r-form").hidden = true; }

  function submitForm(ev) {
    ev.preventDefault();
    var name = str($("f-name").value), unit = str($("f-unit").value), role = str($("f-role").value), team = $("f-team").value;
    if (!name) { $("f-error").textContent = "Enter a name."; return; }
    var dup = roster.members.filter(function (m) { return m.id !== editingId && unit && m.unit.toLowerCase() === unit.toLowerCase(); })[0];
    if (dup) { $("f-error").textContent = "Unit " + unit + " is already assigned to " + dup.name + "."; return; }
    if (editingId) {
      var m = byId(editingId);
      m.name = name; m.unit = unit; m.role = role; m.team = TEAMS.indexOf(team) >= 0 ? team : m.team;
    } else {
      roster.members.push({ id: "m" + Date.now().toString(36), name: name, unit: unit, role: role, team: TEAMS.indexOf(team) >= 0 ? team : "blue" });
    }
    saveRoster();
    closeForm();
    note("r-note", "Roster saved.");
    render();
  }

  function removeMember() {
    if (!editingId) return;
    var id = editingId;
    var idx = -1;
    roster.members.forEach(function (m, i) { if (m.id === id) idx = i; });
    if (idx < 0) return;
    var removed = roster.members.splice(idx, 1)[0];
    var st = state.status[id];
    delete state.status[id];
    saveRoster(); saveCallout();
    closeForm();
    render();
    offerUndo("r-note", removed.name + " removed.", function () {
      roster.members.splice(idx, 0, removed);
      if (st) state.status[id] = st;
      saveRoster(); saveCallout();
      render();
    });
  }

  function loadDefaultRoster() {
    var backup = { roster: JSON.parse(JSON.stringify(roster)), state: JSON.parse(JSON.stringify(state)) };
    var defs = defaultMembers();
    var ids = {};
    defs.forEach(function (m) { ids[m.id] = 1; });
    Object.keys(state.status).forEach(function (k) { if (!ids[k]) delete state.status[k]; });
    try { localStorage.removeItem(KEYS.roster); } catch (e) { /* ignore */ }
    roster = { members: defs, edited: false, updated: null };
    saveCallout();
    closeForm();
    render();
    offerUndo("r-note", "Roster loaded from the app file.", function () {
      roster = backup.roster; state = backup.state;
      if (roster.edited) writeJSON(KEYS.roster, { members: roster.members, updated: roster.updated });
      saveCallout();
      render();
    });
  }

  /* ================= backup and restore ================= */

  var pendingImport = null;

  function backupData() {
    return {
      app: "swat-callout-tracker", format: 1, build: BUILD, exported: Date.now(),
      roster: roster.edited ? roster.members : null,
      callout: state, history: history.items
    };
  }

  function exportBackup() {
    var json = JSON.stringify(backupData(), null, 1);
    var d = new Date();
    var name = "swat-callout-backup-" + d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2) + ".json";
    var file = null;
    try { file = new File([json], name, { type: "application/json" }); } catch (e) { file = null; }
    if (!PREVIEW && file && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: name }).then(function () {
        note("b-note", "Backup shared. Pick Save to Files to keep it.");
      }, function (err) {
        if (err && err.name === "AbortError") return;
        download(json, name);
      });
    } else {
      download(json, name);
    }
  }

  function download(json, name) {
    try {
      var url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
      var a = el("a");
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
      note("b-note", "Backup file created: " + name);
    } catch (e) {
      note("b-note", "Could not create the backup file on this device.");
    }
  }

  function parseBackup(text) {
    var d;
    try { d = JSON.parse(text); } catch (e) { return null; }
    if (!d || d.app !== "swat-callout-tracker" || d.format !== 1) return null;
    return d;
  }

  function onImportFile(ev) {
    var f = ev.target.files && ev.target.files[0];
    ev.target.value = "";
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () {
      var d = parseBackup(String(reader.result));
      if (!d) { pendingImport = null; $("b-confirm").hidden = true; note("b-note", "That file is not a backup from this app."); return; }
      pendingImport = d;
      var h = Array.isArray(d.history) ? d.history.length : 0;
      $("b-note").textContent = "Backup from " + (d.exported ? fmtTime(d.exported) : "unknown date") + " (Build " + (d.build || "?") + ", " + h + " saved callouts). Restoring replaces ALL data on this device.";
      $("b-confirm").hidden = false;
    };
    reader.onerror = function () { note("b-note", "Could not read that file."); };
    reader.readAsText(f);
  }

  function applyImport() {
    var d = pendingImport;
    if (!d) return;
    var before = backupData();
    restoreFrom(d);
    pendingImport = null;
    $("b-confirm").hidden = true;
    offerUndo("b-note", "Backup restored.", function () { restoreFrom(before); });
  }

  function restoreFrom(d) {
    if (Array.isArray(d.roster)) {
      roster = { members: cleanMembers(d.roster), edited: true, updated: Date.now() };
      writeJSON(KEYS.roster, { members: roster.members, updated: roster.updated });
    } else {
      try { localStorage.removeItem(KEYS.roster); } catch (e) { /* ignore */ }
      roster = { members: defaultMembers(), edited: false, updated: null };
    }
    var c = d.callout || {};
    state = {
      mode: "roster",
      roster: ["blue", "red", "full"].indexOf(c.roster) >= 0 ? c.roster : "blue",
      status: cleanStatus(c.status), events: cleanEvents(c.events),
      started: num(c.started), updated: num(c.updated), staleAck: num(c.staleAck)
    };
    history = { items: cleanHistory(d.history) };
    saveCallout(); saveHistory();
    render();
  }

  /* ================= shared UI pieces ================= */

  // Two-tap button with a short "armed" window.
  function armedButton(btn, idleText, armedText, action) {
    var timer = null;
    function disarm() { btn.classList.remove("armed"); btn.textContent = idleText; clearTimeout(timer); }
    btn.addEventListener("click", function () {
      if (!btn.classList.contains("armed")) {
        btn.classList.add("armed");
        btn.textContent = armedText;
        clearTimeout(timer);
        timer = setTimeout(disarm, ARM_MS);
        return;
      }
      disarm();
      action();
    });
  }

  // Shows "<msg> [Undo]" for UNDO_MS.
  function offerUndo(noteId, msg, restore) {
    var n = $(noteId);
    var used = false;
    n.textContent = msg;
    var u = button(null, "Undo", function () {
      if (used) return;
      used = true;
      restore();
      n.textContent = "Restored.";
      setTimeout(function () { if (n.textContent === "Restored.") n.textContent = ""; }, 3000);
    });
    n.appendChild(u);
    clearTimeout(n._t);
    n._t = setTimeout(function () { used = true; if (n.contains(u)) n.textContent = ""; }, UNDO_MS);
  }

  function note(id, msg) {
    var n = $(id);
    clearTimeout(n._t);
    n.textContent = msg;
    n._t = setTimeout(function () { if (n.textContent === msg) n.textContent = ""; }, 6000);
  }

  /* ================= share texts ================= */

  function statusLines(secs, status, lines) {
    var members = flat(secs);
    var c = counts(members, status);
    lines.push("RESPONDING " + c.resp + "/" + c.total + (c.del ? " (" + c.del + " delayed)" : ""));
    secs.forEach(function (sec) {
      if (!sec.members.length) return;
      var r = leadOrder(sec.members.filter(function (m) { return coming(status[m.id]); }));
      if (secs.length > 1) lines.push(sec.label + " " + r.length + "/" + sec.members.length + ":");
      if (!r.length) lines.push("- none");
      r.forEach(function (m) { lines.push("- " + label(m) + (status[m.id] === "delayed" ? " - DELAYED" : "")); });
    });
    tailLines(members, status, lines);
  }

  function tailLines(members, status, lines) {
    var unav = leadOrder(members.filter(function (m) { return status[m.id] === "unavailable"; }));
    var unconf = leadOrder(members.filter(function (m) { return !status[m.id]; }));
    lines.push("");
    lines.push("UNAVAILABLE " + unav.length);
    unav.forEach(function (m) { lines.push("- " + label(m)); });
    lines.push("");
    lines.push("UNCONFIRMED " + unconf.length);
    unconf.forEach(function (m) { lines.push("- " + label(m)); });
  }

  function headerLines(title) {
    var lines = [title];
    if (state.roster === "blue") lines.push("(Blue Team only - Red Team not included)");
    if (state.roster === "red") lines.push("(Red Team only - Blue Team not included)");
    lines.push("As of " + fmtTime(Date.now()));
    if (state.started && anySelections()) lines.push("Callout started " + fmtTime(state.started));
    lines.push("");
    return lines;
  }

  function buildSummary() {
    var lines = headerLines("SWAT CALLOUT STATUS - " + TITLES[state.roster]);
    statusLines(sectionsFor(state.roster, roster.members), state.status, lines);
    return lines.join("\n");
  }

  function buildRoleSummary() {
    var members = flat(sectionsFor(state.roster, roster.members));
    var lines = headerLines("SWAT CALLOUT BY ROLE - " + TITLES[state.roster]);
    var c = counts(members, state.status);
    lines.push("RESPONDING " + c.resp + "/" + c.total + (c.del ? " (" + c.del + " delayed)" : ""));
    var groups = ROLE_GROUPS.map(function (g) { return g.label; }).concat(["No role listed"]);
    groups.forEach(function (g) {
      var inGroup = members.filter(function (m) { return roleGroup(m) === g; });
      if (!inGroup.length) return;
      var r = leadOrder(inGroup.filter(function (m) { return coming(state.status[m.id]); }));
      lines.push("");
      lines.push(g.toUpperCase() + " " + r.length + "/" + inGroup.length + " responding");
      if (!r.length) lines.push("- none");
      r.forEach(function (m) { lines.push("- " + label(m) + (state.status[m.id] === "delayed" ? " - DELAYED" : "")); });
    });
    tailLines(members, state.status, lines);
    return lines.join("\n");
  }

  function buildRecordText(h) {
    var hm = h.members.length ? h.members : roster.members;
    var lines = ["SWAT CALLOUT RECORD - Full SWAT Team"];
    if (h.started) lines.push("Started " + fmtTime(h.started));
    lines.push("Ended " + fmtTime(h.ended));
    lines.push("");
    lines.push("FINAL STATUS");
    statusLines(sectionsFor("full", hm), h.status, lines);
    lines.push("");
    lines.push("LOG");
    if (!h.events.length) lines.push("- none");
    h.events.forEach(function (e) { var t = eventText(e, hm); lines.push(fmtClock(e.t) + " " + t.who + " - " + t.what); });
    return lines.join("\n");
  }

  function hideShareText(id) { var t = $(id); t.hidden = true; t.value = ""; }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed"; ta.style.top = "0"; ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select(); ta.setSelectionRange(0, text.length);
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      if (ok) resolve(); else reject(new Error("copy failed"));
    });
  }

  function shareOrShow(text, textId, noteId) {
    function fallback() {
      var t = $(textId);
      t.value = text;
      t.hidden = false;
      copyText(text).then(
        function () { note(noteId, "Copied. Paste it into a message. The text is also shown below."); },
        function () { note(noteId, "Could not copy automatically. Select the text below and copy it."); }
      );
    }
    if (!PREVIEW && navigator.share) {
      navigator.share({ text: text }).catch(function (err) { if (!err || err.name !== "AbortError") fallback(); });
    } else {
      fallback();
    }
  }

  /* ================= wiring ================= */

  armedButton($("reset"), "End callout", "Tap again to end and save the callout", endCallout);
  armedButton($("f-delete"), "Remove from roster", "Tap again to remove this member", removeMember);
  armedButton($("r-default"), "Load roster from app file", "Tap again to replace the roster", loadDefaultRoster);
  armedButton($("b-confirm"), "Replace all data with this backup", "Tap again to replace ALL data", applyImport);

  document.querySelectorAll("[data-roster]").forEach(function (b) {
    b.addEventListener("click", function () {
      state.roster = b.getAttribute("data-roster");
      saveCallout(); render(); hideShareText("share-text");
    });
  });
  document.querySelectorAll("[data-mode]").forEach(function (b) {
    b.addEventListener("click", function () {
      state.mode = b.getAttribute("data-mode");
      saveCallout(); render(); window.scrollTo(0, 0);
    });
  });

  $("search").addEventListener("input", function () { query.callout = this.value.trim().toLowerCase(); render(); });

  $("stale-reset").addEventListener("click", endCallout);
  $("stale-keep").addEventListener("click", function () { state.staleAck = state.updated; saveCallout(); render(); });

  $("share").addEventListener("click", function () { shareOrShow(buildSummary(), "share-text", "share-note"); });
  $("share-role").addEventListener("click", function () { shareOrShow(buildRoleSummary(), "share-text", "share-note"); });

  $("r-add").addEventListener("click", function () { openForm(null); });
  $("r-form").addEventListener("submit", submitForm);
  $("f-cancel").addEventListener("click", closeForm);
  $("b-export").addEventListener("click", exportBackup);
  $("b-import").addEventListener("change", onImportFile);

  // Used by tests.
  window.__callout = {
    summary: buildSummary, roleSummary: buildRoleSummary,
    record: function (i) { return buildRecordText(history.items[i || 0]); },
    backup: backupData, restore: function (d) { pendingImport = parseBackup(JSON.stringify(d)); return !!pendingImport; }
  };
  window.buildCalloutSummary = buildSummary;

  $("build").textContent = "Build " + BUILD;
  render();
  window.__appStarted = true;

  if (!PREVIEW && "serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js").catch(function () { /* offline support unavailable */ });
    });
  }
})();

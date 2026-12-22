// ==UserScript==
// @name         playcs.cc中文聊天插件
// @namespace    playcs.ime.helper
// @version      1.1.0
// @description  网页版CS中文聊天：Y（可改键）打开输入条，回车发送；引擎没就绪自动等待；带问题日志
// @match        https://playcs.cc/play*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
  "use strict";
  if (window.top !== window.self) return;
  if (window.__playcsImeHelper) return;
  window.__playcsImeHelper = true;

  var VERSION = "1.1.0";
  var HOTKEY_KEY = "playcs_ime_hotkey";
  var LOG_KEY = "playcs_ime_log";
  var MAX_LOG = 200;
  var WAIT_MAX_MS = 60000;

  var composing = false;
  var capturing = false;
  var waitTimer = null;
  var waitStart = 0;
  var logEntries = [];
  var logOpen = false;

  // ---------- 小工具 ----------
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }
  function pad2(n) { return n < 10 ? "0" + n : "" + n; }
  function timeStr(ts) {
    var d = new Date(ts);
    return pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":" + pad2(d.getSeconds());
  }

  // ---------- 热键 ----------
  function normalizeKey(key) {
    if (!key) return "";
    return key.length === 1 ? key.toLowerCase() : key;
  }

  var currentHotkey = "y";
  (function () {
    var saved = lsGet(HOTKEY_KEY);
    if (!saved) return;
    try {
      var v = JSON.parse(saved);
      if (v && typeof v.key === "string" && v.key) currentHotkey = normalizeKey(v.key);
    } catch (e) {}
  })();

  function hotkeyLabel() {
    var k = normalizeKey(currentHotkey);
    return k.length === 1 ? k.toUpperCase() : k;
  }

  // ---------- 问题日志 ----------
  (function () {
    var s = lsGet(LOG_KEY);
    if (!s) return;
    try {
      var a = JSON.parse(s);
      if (Array.isArray(a)) logEntries = a.slice(-MAX_LOG);
    } catch (e) {}
  })();

  function log(msg) {
    logEntries.push({ t: Date.now(), m: String(msg) });
    if (logEntries.length > MAX_LOG) logEntries = logEntries.slice(-MAX_LOG);
    lsSet(LOG_KEY, JSON.stringify(logEntries));
    renderLogs();
    try { console.log("[playcs-ime]", msg); } catch (e) {}
  }

  function renderLogs() {
    var box = document.getElementById("playcs-ime-log");
    if (!box) return;
    box.innerHTML = "";
    for (var i = logEntries.length - 1; i >= 0; i--) {
      var e = logEntries[i];
      var row = document.createElement("div");
      row.style.cssText = "padding:1px 0;word-break:break-all;white-space:pre-wrap;";
      row.textContent = timeStr(e.t) + "  " + e.m;
      box.appendChild(row);
    }
    box.scrollTop = 0;
  }

  function logsToText() {
    var lines = logEntries.map(function (e) { return "[" + timeStr(e.t) + "] " + e.m; });
    return "playcs.cc中文聊天插件 v" + VERSION + "\n" +
      "页面: " + location.href + "\n" +
      "热键: " + hotkeyLabel() + "\n" +
      "时间: " + new Date().toLocaleString() + "\n" +
      "----\n" + lines.join("\n");
  }

  function fallbackCopy(text) {
    try {
      var t = document.createElement("textarea");
      t.value = text;
      t.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0;";
      document.body.appendChild(t);
      t.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(t);
      if (ok) { setStatus("日志已复制", true); log("已复制问题日志"); }
      else setStatus("复制失败，请在日志框里手动选中复制", false);
    } catch (e) {
      setStatus("复制失败，请在日志框里手动选中复制", false);
    }
  }

  function copyLogs() {
    var text = logsToText();
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () {
          setStatus("日志已复制", true);
          log("已复制问题日志");
        }, function () { fallbackCopy(text); });
        return;
      }
    } catch (e) {}
    fallbackCopy(text);
  }

  // ---------- 界面 ----------
  var BTN_CSS = "font:12px/1 'Microsoft YaHei',sans-serif;color:#ddd;background:#2a2a2e;border:1px solid #666;border-radius:4px;padding:4px 8px;cursor:pointer;";

  function ensureUi() {
    var host = document.getElementById("playcs-ime-helper");
    if (host) return host;

    host = document.createElement("div");
    host.id = "playcs-ime-helper";
    host.style.cssText = [
      "position:fixed", "left:50%", "bottom:120px", "transform:translateX(-50%)",
      "z-index:2147483647", "display:none", "width:min(560px,90vw)",
      "font:14px/1.4 'Microsoft YaHei',sans-serif", "color:#eee",
      "background:rgba(18,18,20,.92)", "border:1px solid #555", "border-radius:8px",
      "padding:10px 12px", "box-shadow:0 6px 24px rgba(0,0,0,.5)"
    ].join(";");

    var tip = document.createElement("div");
    tip.id = "playcs-ime-tip";
    tip.style.cssText = "font-size:12px;color:#9aa;margin-bottom:6px;";
    tip.textContent = "打中文 → 回车发送（Shift+回车换行，空回车 / Esc / " + hotkeyLabel() + " 关闭）";

    var ta = document.createElement("textarea");
    ta.id = "playcs-ime-textarea";
    ta.rows = 2;
    ta.placeholder = "在这里输入中文，回车发送到当前对局…";
    ta.style.cssText = [
      "width:100%", "box-sizing:border-box", "resize:none", "font:15px/1.5 'Microsoft YaHei',sans-serif",
      "color:#fff", "background:#222", "border:1px solid #666", "border-radius:4px", "padding:6px 8px", "outline:none"
    ].join(";");

    var status = document.createElement("div");
    status.id = "playcs-ime-status";
    status.style.cssText = "font-size:12px;color:#7bd88f;margin-top:6px;min-height:16px;";

    ["keydown", "keyup", "keypress"].forEach(function (ev) {
      ta.addEventListener(ev, function (e) { e.stopPropagation(); }, true);
    });

    ta.addEventListener("compositionstart", function () { composing = true; });
    ta.addEventListener("compositionend", function () { composing = false; });

    ta.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        e.preventDefault();
        hide();
        return;
      }
      if (e.key === "Enter" && !e.shiftKey) {
        if (composing || e.isComposing || e.keyCode === 229) {
          e.preventDefault();
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        send();
      }
    }, true);

    var bar = document.createElement("div");
    bar.style.cssText = "margin-top:6px;display:flex;gap:8px;align-items:center;";

    var rebindBtn = document.createElement("button");
    rebindBtn.id = "playcs-ime-rebind";
    rebindBtn.type = "button";
    rebindBtn.textContent = "改键：" + hotkeyLabel();
    rebindBtn.title = "点击后按一个新按键，把开关输入条的热键改成它";
    rebindBtn.style.cssText = BTN_CSS;

    var logBtn = document.createElement("button");
    logBtn.id = "playcs-ime-logtoggle";
    logBtn.type = "button";
    logBtn.textContent = "问题日志";
    logBtn.title = "查看脚本运行日志，出问题时可复制给开发者";
    logBtn.style.cssText = BTN_CSS;

    var logBox = document.createElement("div");
    logBox.id = "playcs-ime-log";
    logBox.style.cssText = [
      "display:none", "margin-top:6px", "max-height:150px", "overflow-y:auto",
      "font:12px/1.5 'Consolas','Microsoft YaHei',monospace", "color:#bcd",
      "background:#111", "border:1px solid #444", "border-radius:4px", "padding:4px 6px",
      "user-select:text"
    ].join(";");

    var logBar = document.createElement("div");
    logBar.id = "playcs-ime-logbar";
    logBar.style.cssText = "display:none;margin-top:6px;gap:8px;align-items:center;";

    var copyBtn = document.createElement("button");
    copyBtn.id = "playcs-ime-logcopy";
    copyBtn.type = "button";
    copyBtn.textContent = "复制日志";
    copyBtn.style.cssText = BTN_CSS;

    var clearBtn = document.createElement("button");
    clearBtn.id = "playcs-ime-logclear";
    clearBtn.type = "button";
    clearBtn.textContent = "清空日志";
    clearBtn.style.cssText = BTN_CSS;

    bar.appendChild(rebindBtn);
    bar.appendChild(logBtn);
    logBar.appendChild(copyBtn);
    logBar.appendChild(clearBtn);

    rebindBtn.addEventListener("click", function () { startRebind(); });
    logBtn.addEventListener("click", function () { toggleLog(); });
    copyBtn.addEventListener("click", function () { copyLogs(); });
    clearBtn.addEventListener("click", function () {
      logEntries = [];
      lsDel(LOG_KEY);
      renderLogs();
      setStatus("日志已清空", true);
    });

    host.appendChild(tip);
    host.appendChild(ta);
    host.appendChild(status);
    host.appendChild(bar);
    host.appendChild(logBox);
    host.appendChild(logBar);
    document.documentElement.appendChild(host);
    return host;
  }

  function updateHotkeyUi() {
    var tip = document.getElementById("playcs-ime-tip");
    if (tip) tip.textContent = "打中文 → 回车发送（Shift+回车换行，空回车 / Esc / " + hotkeyLabel() + " 关闭）";
    var b = document.getElementById("playcs-ime-rebind");
    if (b) b.textContent = "改键：" + hotkeyLabel();
    var btn = document.getElementById("playcs-ime-toggle");
    if (btn) btn.title = "打开中文输入条（" + hotkeyLabel() + "）";
  }

  function startRebind() {
    capturing = true;
    setStatus("请按下新的热键…（Esc 取消）", true);
    var b = document.getElementById("playcs-ime-rebind");
    if (b) b.textContent = "按下新键…";
  }

  function toggleLog() {
    logOpen = !logOpen;
    var box = document.getElementById("playcs-ime-log");
    var bar = document.getElementById("playcs-ime-logbar");
    var btn = document.getElementById("playcs-ime-logtoggle");
    if (box) box.style.display = logOpen ? "block" : "none";
    if (bar) bar.style.display = logOpen ? "flex" : "none";
    if (btn) btn.textContent = logOpen ? "收起日志" : "问题日志";
    if (logOpen) renderLogs();
  }

  function setStatus(msg, ok) {
    var el = document.getElementById("playcs-ime-status");
    if (!el) return;
    el.textContent = msg || "";
    el.style.color = ok === false ? "#ff7b7b" : "#7bd88f";
  }

  function show() {
    var host = ensureUi();
    host.style.display = "block";
    var ta = document.getElementById("playcs-ime-textarea");
    setStatus("", true);
    if (ta) {
      ta.value = "";
      setTimeout(function () {
        ta.focus();
        ta.select();
      }, 0);
    }
    log("打开输入条");
  }

  function hide() {
    if (waitTimer) { clearInterval(waitTimer); waitTimer = null; }
    capturing = false;
    var host = document.getElementById("playcs-ime-helper");
    if (host) host.style.display = "none";
    var ta = document.getElementById("playcs-ime-textarea");
    if (ta) ta.value = "";
    var canvas = document.querySelector("canvas");
    if (canvas && typeof canvas.focus === "function") {
      setTimeout(function () { canvas.focus(); }, 0);
    }
    log("关闭输入条");
  }

  function escapeSay(s) {
    return String(s)
      .replace(/\\/g, "\\\\")
      .replace(/"/g, '\\"')
      .replace(/[\r\n]+/g, " ");
  }

  function findEngine() {
    try {
      if (typeof window.engineRunCommand === "function") return window.engineRunCommand;
    } catch (e) {}
    try {
      if (typeof unsafeWindow !== "undefined" && unsafeWindow && typeof unsafeWindow.engineRunCommand === "function") {
        return function (cmd) { return unsafeWindow.engineRunCommand(cmd); };
      }
    } catch (e) {}
    return null;
  }

  function deliver(text) {
    var fn = findEngine();
    if (!fn) return false;
    var cmd = 'say "' + escapeSay(text) + '"';
    var ok = fn(cmd);
    if (ok === false) {
      log("engineRunCommand 拒绝：" + cmd);
      setStatus("引擎拒绝了这条命令", false);
      return false;
    }
    log("已发送：" + text);
    var ta = document.getElementById("playcs-ime-textarea");
    if (ta) ta.value = "";
    setStatus("已发送：" + text, true);
    hide();
    return true;
  }

  function send() {
    var ta = document.getElementById("playcs-ime-textarea");
    if (!ta) return;

    var text = String(ta.value || "").trim();
    if (!text) {
      hide();
      return;
    }

    if (waitTimer) {
      setStatus("正在等引擎就绪，就绪后会自动发送…", true);
      return;
    }

    if (deliver(text)) return;

    log("发送「" + text + "」：引擎还没就绪，开始等待（最多 " + Math.round(WAIT_MAX_MS / 1000) + " 秒）");
    waitStart = Date.now();
    setStatus("引擎还没就绪，正在等它加载…（" + Math.round(WAIT_MAX_MS / 1000) + " 秒内就绪会自动发送）", true);
    waitTimer = setInterval(function () {
      if (findEngine()) {
        clearInterval(waitTimer);
        waitTimer = null;
        log("引擎已就绪（等了 " + ((Date.now() - waitStart) / 1000).toFixed(1) + " 秒），自动发送");
        var box = document.getElementById("playcs-ime-textarea");
        var latest = box && String(box.value || "").trim() ? String(box.value).trim() : text;
        deliver(latest);
        return;
      }
      var left = Math.ceil((WAIT_MAX_MS - (Date.now() - waitStart)) / 1000);
      if (left <= 0) {
        clearInterval(waitTimer);
        waitTimer = null;
        log("等待超时：" + Math.round(WAIT_MAX_MS / 1000) + " 秒内 engineRunCommand 一直没有出现");
        setStatus("等了 " + Math.round(WAIT_MAX_MS / 1000) + " 秒引擎还是没就绪（engineRunCommand 不存在），先确认已经进图", false);
        return;
      }
      setStatus("引擎还没就绪，正在等它加载… 还剩 " + left + " 秒", true);
    }, 300);
  }

  function isTypingTarget(t) {
    if (!t || !t.tagName) return false;
    var tag = t.tagName.toLowerCase();
    return tag === "input" || tag === "textarea" || tag === "select" || t.isContentEditable;
  }

  var MODIFIER_KEYS = { Shift: 1, Control: 1, Alt: 1, Meta: 1, CapsLock: 1, OS: 1 };

  // 热键（默认 Y 开关，可在面板里改）+ 改键捕获
  window.addEventListener("keydown", function (e) {
    if (e.isComposing || e.keyCode === 229) return;

    if (capturing) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.key === "Escape") {
        capturing = false;
        updateHotkeyUi();
        setStatus("已取消改键", true);
        log("取消改键");
        return;
      }
      if (MODIFIER_KEYS[e.key]) return;
      currentHotkey = normalizeKey(e.key);
      lsSet(HOTKEY_KEY, JSON.stringify({ key: currentHotkey }));
      capturing = false;
      updateHotkeyUi();
      setStatus("热键已改为 " + hotkeyLabel(), true);
      log("热键改为 " + hotkeyLabel());
      return;
    }

    if (isTypingTarget(e.target)) return;
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (normalizeKey(e.key) !== normalizeKey(currentHotkey)) return;

    e.preventDefault();
    e.stopImmediatePropagation();
    var host = document.getElementById("playcs-ime-helper");
    var visible = host && host.style.display !== "none";
    if (visible) hide(); else show();
  }, true);

  function initButtons() {
    if (document.getElementById("playcs-ime-toggle")) return;

    var bar = document.createElement("div");
    bar.id = "playcs-ime-buttons";
    bar.style.cssText = "position:fixed;right:14px;bottom:14px;z-index:2147483646;display:flex;gap:8px;align-items:center;";

    function makeBtn(id, text, title) {
      var b = document.createElement("button");
      b.id = id;
      b.type = "button";
      b.textContent = text;
      b.title = title;
      b.style.cssText = [
        "font:12px/1 'Microsoft YaHei',sans-serif", "color:#ddd", "background:rgba(18,18,20,.75)",
        "border:1px solid #555", "border-radius:4px", "padding:6px 10px", "cursor:pointer", "opacity:.6"
      ].join(";");
      b.addEventListener("mouseenter", function () { b.style.opacity = "1"; });
      b.addEventListener("mouseleave", function () { b.style.opacity = ".6"; });
      return b;
    }

    var btn = makeBtn("playcs-ime-toggle", "中文聊天", "打开中文输入条（" + hotkeyLabel() + "）");
    btn.addEventListener("click", function (e) {
      e.stopPropagation();
      show();
    });

    var logBtn = makeBtn("playcs-ime-logbtn", "问题日志", "打开脚本问题日志");
    logBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      show();
      if (!logOpen) toggleLog();
    });

    bar.appendChild(btn);
    bar.appendChild(logBtn);
    document.documentElement.appendChild(bar);
  }

  window.addEventListener("error", function (e) {
    if (e && e.message) log("页面错误：" + e.message + (e.filename ? " @ " + e.filename + ":" + (e.lineno || 0) : ""));
  });
  window.addEventListener("unhandledrejection", function (e) {
    var r = e && e.reason;
    log("Promise 错误：" + (r && r.message ? r.message : String(r)));
  });

  initButtons();
  if (document.readyState !== "complete") window.addEventListener("load", initButtons);
  log("脚本已加载 v" + VERSION + "，热键 " + hotkeyLabel());
})();

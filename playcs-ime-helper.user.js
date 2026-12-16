// ==UserScript==
// @name         playcs.cc中文聊天插件
// @namespace    playcs.ime.helper
// @version      1.0.0
// @description  playcs.cc 页面没有接输入法 composition 事件，中文只能靠脚本送进引擎。F2 打开输入条，回车用 engineRunCommand("say ...") 发出去。
// @match        https://playcs.cc/play*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
  "use strict";
  if (window.top !== window.self) return;
  if (window.__playcsImeHelper) return;
  window.__playcsImeHelper = true;

  var composing = false;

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
    tip.textContent = "打中文 → 回车发送（Shift+回车换行，Esc 关闭）";
    tip.style.cssText = "font-size:12px;color:#9aa;margin-bottom:6px;";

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
      ta.addEventListener(ev, function (e) { e.stopPropagation(); });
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
        if (composing || e.isComposing || e.keyCode === 229) return;
        e.preventDefault();
        send();
      }
    });

    host.appendChild(tip);
    host.appendChild(ta);
    host.appendChild(status);
    document.documentElement.appendChild(host);
    return host;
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
      ta.focus();
      ta.select();
    }
  }

  function hide() {
    var host = document.getElementById("playcs-ime-helper");
    if (host) host.style.display = "none";
    var ta = document.getElementById("playcs-ime-textarea");
    if (ta) ta.value = "";
    var canvas = document.querySelector("canvas");
    if (canvas && typeof canvas.focus === "function") canvas.focus();
  }

  function send() {
    var ta = document.getElementById("playcs-ime-textarea");
    if (!ta) return;
    var text = String(ta.value || "").replace(/[\r\n]+/g, " ").replace(/"/g, "'").trim();
    if (!text) { setStatus("内容为空", false); return; }
    if (typeof window.engineRunCommand !== "function") {
      setStatus("引擎还没就绪（engineRunCommand 不存在），等进图后再试", false);
      return;
    }
    var ok = window.engineRunCommand("say " + text);
    if (ok === false) {
      setStatus("引擎拒绝了这条命令", false);
      return;
    }
    ta.value = "";
    setStatus("已发送：" + text, true);
    hide();
  }

  // F2 打开/关闭输入条（游戏会同时收到一个 F2 键，无默认绑定，无影响）
  window.addEventListener("keydown", function (e) {
    if (e.key === "F2" || e.keyCode === 113) {
      var host = document.getElementById("playcs-ime-helper");
      var visible = host && host.style.display !== "none";
      if (visible) hide(); else show();
    }
  }, true);

  // 右下角小按钮，鼠标点也能开
  window.addEventListener("load", function () {
    if (document.getElementById("playcs-ime-toggle")) return;
    var btn = document.createElement("button");
    btn.id = "playcs-ime-toggle";
    btn.type = "button";
    btn.textContent = "中文聊天";
    btn.title = "打开中文输入条（F2）";
    btn.style.cssText = [
      "position:fixed", "right:14px", "bottom:14px", "z-index:2147483646",
      "font:12px/1 'Microsoft YaHei',sans-serif", "color:#ddd", "background:rgba(18,18,20,.75)",
      "border:1px solid #555", "border-radius:4px", "padding:6px 10px", "cursor:pointer", "opacity:.6"
    ].join(";");
    btn.addEventListener("mouseenter", function () { btn.style.opacity = "1"; });
    btn.addEventListener("mouseleave", function () { btn.style.opacity = ".6"; });
    btn.addEventListener("click", function (e) {
      e.stopPropagation();
      show();
    });
    document.documentElement.appendChild(btn);
  });
})();

// ═══════════════════════════════════════════════════════════════════
//  LiveScratch v3 — Multiplayer para PenguinMod + Snail IDE
//  Compatible con: PenguinMod, Snail IDE, TurboWarp
//  Cargar en: Extensiones → Extensión personalizada → pegar URL
// ═══════════════════════════════════════════════════════════════════

(function (Scratch) {
  "use strict";

  if (window.__liveScratchLoaded) return;
  window.__liveScratchLoaded = true;

  const WS_URL      = "wss://fldrnl-8080.csb.app";
  const SYNC_DELAY  = 500;   // debounce estado completo (ms)
  const CURSOR_MS   = 50;    // frecuencia cursores

  // ══════════════════════════════════════════════════════════════
  //  CSS
  // ══════════════════════════════════════════════════════════════

  document.head.insertAdjacentHTML("beforeend", `<style>
    #__ls_bar {
      position:fixed; top:0; left:50%; transform:translateX(-50%);
      z-index:999999; background:#0f0f1a;
      border:1px solid rgba(255,255,255,.1); border-top:none;
      border-radius:0 0 14px 14px; padding:6px 16px;
      display:flex; align-items:center; gap:9px;
      font-family:'JetBrains Mono',monospace,sans-serif;
      font-size:11px; color:#fff;
      box-shadow:0 6px 30px rgba(0,0,0,.6);
      user-select:none; white-space:nowrap;
      transition:opacity .3s;
    }
    #__ls_bar:hover { opacity:1 !important; }
    #__ls_bar input {
      background:rgba(255,255,255,.07);
      border:1px solid rgba(255,255,255,.13);
      border-radius:6px; padding:3px 9px;
      color:#fff; font-family:inherit; font-size:11px;
      outline:none; transition:border .2s;
    }
    #__ls_bar input:focus { border-color:rgba(255,255,255,.4); }
    #__ls_bar button {
      border:none; border-radius:7px; padding:4px 13px;
      font-family:inherit; font-size:11px; font-weight:700;
      cursor:pointer; transition:filter .15s, transform .1s;
    }
    #__ls_bar button:hover  { filter:brightness(1.2); }
    #__ls_bar button:active { transform:scale(.95); }
    .ls-sep { color:rgba(255,255,255,.12); }

    /* modal */
    #__ls_modal_bg {
      position:fixed; inset:0; z-index:9999999;
      background:rgba(0,0,0,.7);
      display:flex; align-items:center; justify-content:center;
      backdrop-filter:blur(6px);
    }
    #__ls_modal {
      background:#0f0f1a;
      border:1px solid rgba(255,255,255,.12);
      border-radius:18px; padding:32px 36px; min-width:330px;
      font-family:'JetBrains Mono',monospace; color:#fff;
      box-shadow:0 24px 70px rgba(0,0,0,.8);
      display:flex; flex-direction:column; gap:16px;
      animation:ls_pop .18s ease;
    }
    @keyframes ls_pop {
      from { transform:scale(.9); opacity:0; }
      to   { transform:scale(1);  opacity:1; }
    }
    #__ls_modal h2  { margin:0; font-size:15px; letter-spacing:.04em; }
    #__ls_modal label {
      font-size:9px; color:rgba(255,255,255,.35);
      letter-spacing:.1em; margin-bottom:4px; display:block;
    }
    #__ls_modal input {
      background:rgba(255,255,255,.07);
      border:1px solid rgba(255,255,255,.15);
      border-radius:8px; padding:8px 12px; color:#fff;
      font-family:inherit; font-size:13px;
      outline:none; width:100%; box-sizing:border-box;
      transition:border .2s;
    }
    #__ls_modal input:focus { border-color:#3d5aff; }
    .ls_row { display:flex; gap:10px; }
    .ls_row button {
      flex:1; padding:10px; font-size:12px;
      border-radius:9px; border:none; cursor:pointer;
      font-family:inherit; font-weight:700;
      transition:filter .15s;
    }
    .ls_row button:hover { filter:brightness(1.15); }

    /* código grande */
    .ls_code_big {
      font-size:28px; letter-spacing:8px; font-weight:700;
      color:#4fffb0; text-align:center; padding:12px;
      background:rgba(79,255,176,.07);
      border:1px solid rgba(79,255,176,.2);
      border-radius:10px; cursor:pointer;
      transition:background .2s;
      user-select:all;
    }
    .ls_code_big:hover { background:rgba(79,255,176,.14); }

    /* toast */
    .ls_toast {
      position:fixed; bottom:24px; left:50%;
      transform:translateX(-50%);
      background:#1a1a2e; border:1px solid rgba(255,255,255,.1);
      border-radius:10px; padding:10px 20px;
      font-family:monospace; font-size:12px; color:#fff;
      z-index:9999999; box-shadow:0 8px 30px rgba(0,0,0,.5);
      animation:ls_pop .2s ease;
      pointer-events:none;
    }

    /* chat */
    #__ls_chat {
      position:fixed; bottom:16px; right:16px; z-index:999998;
      background:rgba(10,10,22,.93);
      border:1px solid rgba(255,255,255,.08);
      border-radius:12px; width:240px; max-height:200px;
      overflow-y:auto; padding:10px;
      font-family:monospace; font-size:11px;
      color:rgba(255,255,255,.8);
      backdrop-filter:blur(12px); display:none;
    }
    #__ls_chat .ls_msg { margin-bottom:5px; line-height:1.5; word-break:break-word; }

    /* cursores */
    #__ls_cursors {
      position:fixed; inset:0;
      pointer-events:none; z-index:999997;
    }
  </style>`);

  // ══════════════════════════════════════════════════════════════
  //  UTILS
  // ══════════════════════════════════════════════════════════════

  function toast(msg, ms = 2500) {
    const el = document.createElement("div");
    el.className = "ls_toast";
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), ms);
  }

  function findVM() {
    if (window.vm?.runtime?.targets) return window.vm;
    const all = document.querySelectorAll("*");
    for (const el of all) {
      const key = Object.keys(el).find(k =>
        k.startsWith("__reactFiber") || k.startsWith("__reactInternalInstance")
      );
      if (!key) continue;
      let f = el[key];
      while (f) {
        const v = f?.memoizedProps?.vm || f?.stateNode?.props?.vm;
        if (v?.runtime?.targets) return v;
        f = f.return;
      }
    }
    return null;
  }

  // Esperar el workspace de ScratchBlocks (donde viven los bloques del editor)
  function findWorkspace() {
    // PenguinMod / Snail IDE exponen ScratchBlocks o Blockly globalmente
    const SB = window.ScratchBlocks || window.Blockly;
    if (!SB) return null;
    const ws = SB.getMainWorkspace?.() || SB.mainWorkspace;
    if (ws?.addChangeListener) return ws;
    return null;
  }

  // ══════════════════════════════════════════════════════════════
  //  CLASE PRINCIPAL
  // ══════════════════════════════════════════════════════════════

  class LiveScratch {
    constructor() {
      this.ws        = null;
      this.myId      = null;
      this.isHost    = false;
      this.peers     = {};
      this.roomId    = null;
      this.myName    = "jugador";
      this.myColor   = "#4f9fff";

      this._applying      = false;
      this._syncTimer     = null;
      this._lastSentState = null;
      this._wsHooked      = false;

      this._buildUI();
      this._buildCursorCanvas();
      this._buildChat();
      this._cursorLoop();
      this._waitAndHookWorkspace();
    }

    // ── UI ─────────────────────────────────────────────────────

    _buildUI() {
      const bar = document.createElement("div");
      bar.id = "__ls_bar";
      bar.innerHTML = `
        <span id="ls_dot" style="width:9px;height:9px;border-radius:50%;background:#ff4f4f;flex-shrink:0;transition:background .3s,box-shadow .3s"></span>
        <span id="ls_status" style="color:rgba(255,255,255,.4);min-width:160px">desconectado</span>
        <span class="ls-sep">|</span>
        <span id="ls_peers" style="color:rgba(255,255,255,.35)">0 online</span>
        <span class="ls-sep">|</span>
        <button id="ls_btn_create" style="background:#22c55e;color:#fff">+ Crear sala</button>
        <button id="ls_btn_join"   style="background:#3d5aff;color:#fff">Unirse →</button>
        <button id="ls_btn_leave"  style="background:#ef4444;color:#fff;display:none">Salir ×</button>
        <span class="ls-sep">|</span>
        <input  id="ls_chat_inp" placeholder="chat..." style="width:100px">
        <button id="ls_chat_send" style="background:rgba(255,255,255,.1);color:#fff">↵</button>
      `;
      document.body.appendChild(bar);

      document.getElementById("ls_btn_create").onclick = () => this._openModal("create");
      document.getElementById("ls_btn_join").onclick   = () => this._openModal("join");
      document.getElementById("ls_btn_leave").onclick  = () => this._disconnect();

      const inp  = document.getElementById("ls_chat_inp");
      const sendChat = () => {
        const t = inp.value.trim(); if (!t) return;
        this._send({ type:"chat", name:this.myName, text:t });
        this._addChat(this.myName, t, this.myColor, true);
        inp.value = "";
      };
      document.getElementById("ls_chat_send").onclick = sendChat;
      inp.addEventListener("keydown", e => { if (e.key === "Enter") sendChat(); });
      inp.addEventListener("focus", () => { document.getElementById("__ls_chat").style.display = "block"; });
    }

    _setConnected(on) {
      const dot = document.getElementById("ls_dot");
      dot.style.background = on ? "#4fffb0" : "#ff4f4f";
      dot.style.boxShadow  = on ? "0 0 8px #4fffb0" : "none";

      const label = on
        ? `🟢 sala: ${this.roomId} · ${this.isHost ? "👑 host" : "👤 guest"}`
        : "desconectado";
      document.getElementById("ls_status").textContent = label;
      document.getElementById("ls_status").style.color = on ? "#4fffb0" : "rgba(255,255,255,.4)";
      document.getElementById("ls_btn_leave").style.display = on ? "" : "none";
    }

    _setPeers(n) {
      document.getElementById("ls_peers").textContent = `${n} online`;
    }

    // ── Modal ───────────────────────────────────────────────────

    _openModal(mode) {
      document.getElementById("__ls_modal_bg")?.remove();
      const code = Math.random().toString(36).slice(2, 8).toUpperCase();

      const bg = document.createElement("div");
      bg.id = "__ls_modal_bg";

      bg.innerHTML = `<div id="__ls_modal">
        <h2 style="color:${mode==="create"?"#4fffb0":"#7c9fff"}">
          ${mode === "create" ? "🟢 Crear sala nueva" : "🔵 Unirse a sala"}
        </h2>

        <div>
          <label>TU NOMBRE</label>
          <input id="ml_name" value="${this.myName}" maxlength="24">
        </div>

        <div style="display:flex;gap:12px;align-items:flex-end">
          <div style="flex:1">
            <label>TU COLOR</label>
            <input type="color" id="ml_color" value="${this.myColor}"
              style="height:38px;width:100%;cursor:pointer;border-radius:8px">
          </div>
        </div>

        ${mode === "create" ? `
          <div>
            <label>CÓDIGO DE SALA — COMPARTILO CON TU AMIGO</label>
            <div id="ml_code_display" class="ls_code_big" title="Clic para copiar">${code}</div>
            <div style="text-align:center;margin-top:6px">
              <button id="ml_copy_btn"
                style="background:#22c55e;color:#fff;border:none;border-radius:8px;padding:6px 18px;cursor:pointer;font-family:monospace;font-size:11px;font-weight:700">
                📋 Copiar código
              </button>
            </div>
          </div>
        ` : `
          <div>
            <label>CÓDIGO DE SALA (pedíselo a quien creó la sala)</label>
            <input id="ml_code_input" placeholder="ej: K7XM2Q"
              style="font-size:20px;letter-spacing:6px;text-align:center;text-transform:uppercase;font-weight:700"
              maxlength="8" autofocus>
          </div>
        `}

        <div class="ls_row">
          <button onclick="document.getElementById('__ls_modal_bg').remove()"
            style="background:rgba(255,255,255,.08);color:rgba(255,255,255,.6)">
            Cancelar
          </button>
          <button id="ml_confirm"
            style="background:${mode==="create"?"#22c55e":"#3d5aff"};color:#fff">
            ${mode === "create" ? "✅ Crear y entrar" : "🚀 Unirse"}
          </button>
        </div>
      </div>`;

      document.body.appendChild(bg);
      bg.addEventListener("click", e => { if (e.target === bg) bg.remove(); });

      if (mode === "create") {
        document.getElementById("ml_code_display").onclick = () => {
          navigator.clipboard.writeText(code).then(() => toast("✅ Código copiado: " + code));
        };
        document.getElementById("ml_copy_btn").onclick = () => {
          navigator.clipboard.writeText(code).then(() => {
            toast("✅ Código copiado: " + code);
            document.getElementById("ml_copy_btn").textContent = "✓ Copiado!";
          });
        };
      } else {
        const inp = document.getElementById("ml_code_input");
        inp?.focus();
        inp?.addEventListener("input", e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,""); });
        inp?.addEventListener("keydown", e => { if (e.key === "Enter") document.getElementById("ml_confirm").click(); });
      }

      document.getElementById("ml_confirm").onclick = () => {
        const name  = document.getElementById("ml_name").value.trim() || "jugador";
        const color = document.getElementById("ml_color").value;
        const roomCode = mode === "create"
          ? code
          : (document.getElementById("ml_code_input")?.value.trim().toUpperCase() || "");

        if (!roomCode) { toast("⚠️ Ingresá el código de sala"); return; }

        this.myName  = name;
        this.myColor = color;
        this.roomId  = roomCode;
        bg.remove();
        this._connect();
      };
    }

    // ── Cursores ────────────────────────────────────────────────

    _buildCursorCanvas() {
      const cv = document.createElement("canvas");
      cv.id = "__ls_cursors";
      cv.width  = window.innerWidth;
      cv.height = window.innerHeight;
      document.body.appendChild(cv);
      this._cursorCV  = cv;
      this._cursorCTX = cv.getContext("2d");
      window.addEventListener("resize", () => {
        cv.width  = window.innerWidth;
        cv.height = window.innerHeight;
      });

      let lastSend = 0;
      window.addEventListener("mousemove", (e) => {
        const now = Date.now();
        if (now - lastSend < CURSOR_MS || this.ws?.readyState !== 1) return;
        lastSend = now;
        this._send({ type:"cursor", name:this.myName, color:this.myColor, x:e.clientX, y:e.clientY });
      });
    }

    _cursorLoop() {
      const lerp   = (a, b, t) => a + (b-a)*t;
      const interp = {};

      const frame = () => {
        requestAnimationFrame(frame);
        const ctx = this._cursorCTX;
        const W   = this._cursorCV.width;
        const H   = this._cursorCV.height;
        ctx.clearRect(0, 0, W, H);
        const now = Date.now();

        for (const [id, p] of Object.entries(this.peers)) {
          if (now - p.ts > 5000) continue;
          if (!interp[id]) interp[id] = { x:p.x, y:p.y };
          interp[id].x = lerp(interp[id].x, p.x, 0.22);
          interp[id].y = lerp(interp[id].y, p.y, 0.22);
          const { x, y } = interp[id];
          const alpha    = Math.max(0, 1 - (now - p.ts) / 5000);

          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(x, y);

          // flecha cursor
          ctx.shadowBlur  = 12;
          ctx.shadowColor = p.color;
          ctx.beginPath();
          ctx.moveTo(0,0); ctx.lineTo(0,17); ctx.lineTo(4.5,13);
          ctx.lineTo(7.5,20); ctx.lineTo(9.5,19); ctx.lineTo(6.5,12); ctx.lineTo(12,12);
          ctx.closePath();
          ctx.fillStyle   = p.color;
          ctx.strokeStyle = "rgba(255,255,255,.85)";
          ctx.lineWidth   = 1.3;
          ctx.fill();
          ctx.stroke();
          ctx.shadowBlur = 0;

          // label
          ctx.font = "bold 11px monospace";
          const tw = ctx.measureText(p.name).width;
          ctx.fillStyle = "rgba(0,0,0,.6)";
          ctx.beginPath(); ctx.roundRect(13, 2, tw+10, 18, 5); ctx.fill();
          ctx.fillStyle = "#fff";
          ctx.fillText(p.name, 18, 15);

          ctx.restore();
        }

        for (const id of Object.keys(interp))
          if (!this.peers[id]) delete interp[id];
      };
      frame();
    }

    // ── Chat ────────────────────────────────────────────────────

    _buildChat() {
      const chat = document.createElement("div");
      chat.id = "__ls_chat";
      document.body.appendChild(chat);
    }

    _addChat(name, text, color, isMe = false) {
      const chat = document.getElementById("__ls_chat");
      chat.style.display = "block";
      const el = document.createElement("div");
      el.className = "ls_msg";
      el.style.textAlign = isMe ? "right" : "left";
      el.innerHTML = `<span style="color:${color};font-weight:700">${name}</span>: ${text}`;
      chat.appendChild(el);
      chat.scrollTop = chat.scrollHeight;
      clearTimeout(this._chatTimer);
      this._chatTimer = setTimeout(() => {
        if (document.activeElement?.id !== "ls_chat_inp")
          chat.style.display = "none";
      }, 6000);
    }

    // ── WebSocket ───────────────────────────────────────────────

    _connect() {
      if (this.ws) { this.ws.onclose = null; this.ws.close(); }
      this.ws = new WebSocket(WS_URL);
      this.ws.onopen    = () => this._send({ type:"join", room:this.roomId });
      this.ws.onerror   = () => this.ws.close();
      this.ws.onclose   = () => {
        this._setConnected(false);
        this.peers = {};
        setTimeout(() => this._connect(), 2000);
      };
      this.ws.onmessage = ({ data }) => {
        let msg; try { msg = JSON.parse(data); } catch { return; }
        this._handleMsg(msg);
      };
    }

    _disconnect() {
      if (this.ws) { this.ws.onclose = null; this.ws.close(); this.ws = null; }
      this.peers = {};
      this._setConnected(false);
      this._setPeers(0);
      toast("👋 Saliste de la sala");
    }

    _send(obj) {
      if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(obj));
    }

    // ── Mensajes entrantes ──────────────────────────────────────

    _handleMsg(msg) {
      switch (msg.type) {

        case "joined":
          this.myId   = msg.id;
          this.isHost = msg.isHost;
          this._setConnected(true);
          this._setPeers(msg.clients);

          // ← hookear el workspace AHORA que estamos conectados
          this._hookWorkspace();

          if (msg.state) {
            this._applyState(msg.state);
          } else if (!msg.isHost) {
            this._send({ type:"request_state" });
          } else {
            // soy host y sala nueva → mandar mi estado inicial
            setTimeout(() => this._forceSend(), 300);
          }
          toast(`✅ Conectado a sala ${this.roomId} · ${this.isHost ? "sos el host 👑" : "sos guest"}`);
          break;

        case "send_state_to":
          this._send({ type:"state_for", target:msg.target, data:this._getState() });
          break;

        case "state":
          this._applyState(msg.data);
          break;

        case "peer_joined":
          this._setPeers(msg.clients);
          toast(`👤 Nuevo jugador se unió (${msg.clients} online)`);
          // host manda su estado al nuevo
          if (this.isHost) {
            setTimeout(() => {
              this._send({ type:"state_for", target:msg.id, data:this._getState() });
            }, 800);
          }
          break;

        case "peer_left":
          delete this.peers[msg.id];
          this._setPeers(msg.clients);
          if (msg.newHost === this.myId) {
            this.isHost = true;
            this._setConnected(true);
            toast("👑 Ahora sos el host");
          }
          break;

        case "cursor":
          this.peers[msg.id] = { name:msg.name, color:msg.color, x:msg.x, y:msg.y, ts:Date.now() };
          break;

        case "chat":
          this._addChat(msg.name, msg.text, this.peers[msg.id]?.color ?? "#aaa");
          break;
      }
    }

    // ══════════════════════════════════════════════════════════
    //  SYNC DEL PROYECTO — LA PARTE IMPORTANTE
    // ══════════════════════════════════════════════════════════

    _getState() {
      const vm = findVM();
      try { return vm?.toJSON() ?? null; } catch { return null; }
    }

    _applyState(json) {
      if (!json || this._applying) return;
      this._applying = true;
      const vm = findVM();
      try {
        vm?.fromJSON(json);
        this._lastSentState = json;
      } catch (e) {
        console.warn("[LiveScratch] Error aplicando estado:", e);
      }
      // después de aplicar, re-renderizar el workspace de bloques
      setTimeout(() => {
        try {
          const ws = findWorkspace();
          ws?.render?.();
        } catch {}
        this._applying = false;
      }, 150);
    }

    _forceSend() {
      const s = this._getState();
      if (!s) return;
      this._lastSentState = s;
      this._send({ type:"state", data:s });
    }

    _scheduleSend(delay = SYNC_DELAY) {
      clearTimeout(this._syncTimer);
      this._syncTimer = setTimeout(() => {
        if (this.ws?.readyState !== 1 || this._applying) return;
        const s = this._getState();
        if (!s || s === this._lastSentState) return;
        this._lastSentState = s;
        this._send({ type:"state", data:s });
      }, delay);
    }

    // ══════════════════════════════════════════════════════════
    //  HOOKEAR EL WORKSPACE DE SCRATCH-BLOCKS
    //  Este es el fix real: escuchar cambios del editor de bloques
    // ══════════════════════════════════════════════════════════

    _waitAndHookWorkspace() {
      // intentar cada 500ms hasta encontrar el workspace
      const try_ = (n = 0) => {
        if (this._wsHooked) return;
        const ws = findWorkspace();
        if (ws) { this._doHookWorkspace(ws); return; }
        if (n < 60) setTimeout(() => try_(n+1), 500);
      };
      try_();
    }

    _hookWorkspace() {
      // llamado cuando nos conectamos, para asegurarnos
      if (this._wsHooked) return;
      const ws = findWorkspace();
      if (ws) this._doHookWorkspace(ws);
    }

    _doHookWorkspace(workspace) {
      if (this._wsHooked) return;
      this._wsHooked = true;

      // ← AQUÍ ES DONDE DETECTAMOS CAMBIOS EN LOS BLOQUES
      // ScratchBlocks/Blockly emite eventos por cada acción del usuario
      workspace.addChangeListener((event) => {
        // ignorar eventos de UI (scroll, selección, etc.)
        const ignored = [
          "viewport_change", "selected", "theme_change",
          "click", "drag", "marker_move",
        ];
        const SB = window.ScratchBlocks || window.Blockly;
        const evType = typeof event.type === "string"
          ? event.type
          : Object.keys(SB?.Events ?? {}).find(k => SB.Events[k] === event.type) ?? "";

        if (ignored.some(s => evType.toLowerCase().includes(s))) return;
        if (this._applying) return;

        // mandar sync con debounce
        this._scheduleSend(300);
      });

      console.log("✅ [LiveScratch] Workspace hookeado — los bloques se sincronizan");

      // también hookear el VM para cambios de sprites/variables
      const vm = findVM();
      if (vm) {
        const vmEvents = [
          "targetsUpdate", "SCRIPT_GLOW_ON", "COSTUME_UPDATE",
          "VARIABLE_UPDATE", "SPRITE_INFO_REPORT",
        ];
        for (const ev of vmEvents) {
          try {
            vm.runtime.on(ev, () => { if (!this._applying) this._scheduleSend(); });
          } catch {}
        }

        // bandera verde → sync inmediato
        const origGF = vm.greenFlag?.bind(vm);
        if (origGF) vm.greenFlag = (...a) => { const r = origGF(...a); this._scheduleSend(0); return r; };
      }
    }

    // ── API para los bloques de Scratch ────────────────────────

    get connected() { return this.ws?.readyState === 1; }

    openCreate()  { this._openModal("create"); }
    openJoin()    { this._openModal("join");   }
    leave()       { this._disconnect(); }

    getMyId()    { return this.myId   ?? ""; }
    getMyName()  { return this.myName ?? ""; }
    getRoomId()  { return this.roomId ?? ""; }
    getPeers()   { return Object.keys(this.peers).length + (this.myId ? 1 : 0); }
    getIsHost()  { return this.isHost; }

    getPeerName(id)  { return this.peers[id]?.name  ?? ""; }
    getPeerColor(id) { return this.peers[id]?.color ?? ""; }
    getPeerX(id)     { return Math.round(this.peers[id]?.x ?? 0); }
    getPeerY(id)     { return Math.round(this.peers[id]?.y ?? 0); }

    chat(text) {
      if (!text) return;
      this._send({ type:"chat", name:this.myName, text:String(text).slice(0,200) });
      this._addChat(this.myName, String(text), this.myColor, true);
    }
  }

  // ══════════════════════════════════════════════════════════════
  //  EXTENSIÓN SCRATCH
  // ══════════════════════════════════════════════════════════════

  const ls = new LiveScratch();
  window.__liveScratch = ls;

  class LiveScratchExtension {
    getInfo() {
      const B = Scratch.BlockType;
      const A = Scratch.ArgumentType;
      return {
        id:    "liveScratch",
        name:  "🌐 LiveScratch",
        color: "#1a2a4a",
        blocks: [

          // ── Sala ─────────────────────────────────────────────
          { opcode:"openCreate", blockType:B.COMMAND, text:"crear sala nueva" },
          { opcode:"openJoin",   blockType:B.COMMAND, text:"unirse a sala" },
          { opcode:"leave",      blockType:B.COMMAND, text:"salir de la sala" },
          "---",

          // ── Info propia ───────────────────────────────────────
          { opcode:"getMyId",   blockType:B.REPORTER, text:"mi ID" },
          { opcode:"getMyName", blockType:B.REPORTER, text:"mi nombre" },
          { opcode:"getRoomId", blockType:B.REPORTER, text:"código de sala" },
          { opcode:"getPeers",  blockType:B.REPORTER, text:"jugadores en sala" },
          { opcode:"isConnected", blockType:B.BOOLEAN, text:"¿conectado?" },
          { opcode:"isHost",      blockType:B.BOOLEAN, text:"¿soy el host?" },
          "---",

          // ── Info de otros ─────────────────────────────────────
          {
            opcode:"getPeerName", blockType:B.REPORTER, text:"nombre de [ID]",
            arguments:{ ID:{ type:A.STRING, defaultValue:"abc123" } },
          },
          {
            opcode:"getPeerColor", blockType:B.REPORTER, text:"color de [ID]",
            arguments:{ ID:{ type:A.STRING, defaultValue:"abc123" } },
          },
          {
            opcode:"getPeerX", blockType:B.REPORTER, text:"cursor X de [ID]",
            arguments:{ ID:{ type:A.STRING, defaultValue:"abc123" } },
          },
          {
            opcode:"getPeerY", blockType:B.REPORTER, text:"cursor Y de [ID]",
            arguments:{ ID:{ type:A.STRING, defaultValue:"abc123" } },
          },
          "---",

          // ── Chat ──────────────────────────────────────────────
          {
            opcode:"sendChat", blockType:B.COMMAND, text:"enviar mensaje [TEXT]",
            arguments:{ TEXT:{ type:A.STRING, defaultValue:"hola!" } },
          },
        ]
      };
    }

    openCreate()     { ls.openCreate(); }
    openJoin()       { ls.openJoin(); }
    leave()          { ls.leave(); }
    getMyId()        { return ls.getMyId(); }
    getMyName()      { return ls.getMyName(); }
    getRoomId()      { return ls.getRoomId(); }
    getPeers()       { return ls.getPeers(); }
    isConnected()    { return ls.connected; }
    isHost()         { return ls.getIsHost(); }
    getPeerName(a)   { return ls.getPeerName(a.ID); }
    getPeerColor(a)  { return ls.getPeerColor(a.ID); }
    getPeerX(a)      { return ls.getPeerX(a.ID); }
    getPeerY(a)      { return ls.getPeerY(a.ID); }
    sendChat(a)      { ls.chat(a.TEXT); }
  }

  Scratch.extensions.register(new LiveScratchExtension());

})(Scratch);

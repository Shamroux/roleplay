// =========================================================================
// MOTEUR MULTI-INSTANCES RP — NÉVARIS
// Charge SYNCHRONEMENT dans <head> avant les scripts des pages.
// - L'instance par défaut « Nevaris - Vierbreena » utilise les clés d'origine
//   (préfixe vide "") : 0 migration risquée, 100 % compatible avec les données
//   existantes (Chrome, APK Android et sync_state.json).
// - Chaque nouvelle partie RP possède son propre espace isolé : inst_<id>__<clé>
//   synchronisé automatiquement PC <-> Android.
// =========================================================================
(function () {
  if (window.NevarisInstances) return;

  const REGISTRY_KEY = "nevaris_instances_v1";
  const ACTIVE_KEY = "nevaris_active_instance_v1";
  const SESSION_KEY = "__nevaris_session_launched__";
  const NEXT_URL_KEY = "__nevaris_next_url__";
  const THEME_KEY = "nevaris_theme";
  const DEFAULT_ID = "nevaris_vierbreena";
  const VALID_THEMES = new Set(["violet", "ocean", "parchment", "sylvarene", "drakmor", "aethelgard"]);

  function isSessionLaunched() {
    try { return sessionStorage.getItem(SESSION_KEY) === "1"; } catch (e) { return false; }
  }
  function markSessionLaunched() {
    try { sessionStorage.setItem(SESSION_KEY, "1"); } catch (e) {}
  }
  function consumeNextUrl() {
    try {
      const next = sessionStorage.getItem(NEXT_URL_KEY) || "";
      sessionStorage.removeItem(NEXT_URL_KEY);
      if (next && !/^https?:/i.test(next) && !next.startsWith("//")) return next;
    } catch (e) {}
    return "";
  }
  function sanitizeColor(c, fallback = "#8a5cf5") {
    const s = String(c || "").trim();
    return /^#[0-9a-f]{6}$/i.test(s) ? s : fallback;
  }

  const CANON_STARTER_JOURNAL = {
    npcs: [
      { id: "npc_lina", name: "Lina", role: "Alliée fidèle", faction: "Chaudron Percé", att: "ally", note: "Affranchie de fait, confidente et compagne proche de Vierbreena." },
      { id: "npc_bram", name: "Bram « Le Rasoir »", role: "Chef de bande", faction: "Les Crocs-de-Fer", att: "ally", note: "Tenancier du Chaudron Percé, confiance stratégique totale." },
      { id: "npc_jorik", name: "Jorik « Le Borgne »", role: "Oncle adoptif", faction: "Les Crocs-de-Fer", att: "ally", note: "Lien familial secret avec Vierbreena." },
      { id: "npc_grisard", name: "Maître Grisard", role: "Receleur", faction: "Pont-aux-Rats", att: "neutral", note: "Pragmatique et discret dans les Quartiers Noirs." },
      { id: "npc_zorath", name: "Zorath Kharn", role: "Grand-Maître", faction: "Les Démons Masqués", att: "wary", note: "Père biologique de Vierbreena, figure légendaire et dangereuse." },
      { id: "npc_chardon", name: "Frères Chardon", role: "Malfrats à gages", faction: "Indépendants", att: "enemy", note: "Garrick & Mael, en chasse dans les Quartiers Noirs." }
    ],
    quests: [
      { id: "q_demons", title: "Remonter la piste des Démons Masqués & Zorath Kharn", note: "Étendre l'influence à Val-du-Roi et attirer l'attention du syndicat", status: "open" },
      { id: "q_trace", title: "Maîtriser l'Art du Tracé & faire progresser l'Harmonie", note: "Pratiquer les tracés élémentaires en toute discrétion", status: "open" }
    ],
    links: []
  };

  const CAMPAIGN_KEYS = [
    "state",
    "pts",
    "nevaris_characters_v1",
    "nevaris_accounts_v1",
    "nevaris_fav_names",
    "nevaris_dice_room_v1",
    "nevaris_dice_rolls_v1",
    "nevaris_world_v1",
    "nevaris_notes_v1",
    "nevaris_grimoire_v1",
    "nevaris_journal_v1",
    "nevaris_chronicle_v1",
    "nevaris_map_v1"
  ];
  const CAMPAIGN_KEY_SET = new Set(CAMPAIGN_KEYS);

  // Sauvegarder les vraies méthodes natives Storage AVANT toute interception
  const nativeGet = Storage.prototype.getItem;
  const nativeSet = Storage.prototype.setItem;
  const nativeRemove = Storage.prototype.removeItem;

  function evictBackups() {
    try {
      const toDel = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith("__backup_")) toDel.push(k);
      }
      toDel.forEach(k => nativeRemove.call(window.localStorage, k));
    } catch (e) {}
  }

  function safeNativeSet(storage, k, v) {
    const str = String(v);
    try {
      nativeSet.call(storage, k, str);
      return true;
    } catch (e) {
      if (storage === window.localStorage) {
        evictBackups();
        try {
          nativeSet.call(storage, k, str);
          return true;
        } catch (e2) {}
      }
      return false;
    }
  }

  const RAW = {
    getItem: k => nativeGet.call(window.localStorage, k),
    setItem: (k, v) => safeNativeSet(window.localStorage, k, v),
    removeItem: k => nativeRemove.call(window.localStorage, k)
  };

  // Appliquer le thème immédiatement dans <head> (zéro flash violet au chargement)
  try {
    const savedTheme = RAW.getItem(THEME_KEY);
    if (savedTheme && VALID_THEMES.has(savedTheme) && typeof document !== "undefined" && document.documentElement) {
      document.documentElement.setAttribute("data-theme", savedTheme);
    }
  } catch (e) {}

  function makeDefaultInstance() {
    return {
      id: DEFAULT_ID,
      name: "Nevaris - Vierbreena",
      icon: "🌙",
      color: "#8a5cf5",
      universe: "Névaris",
      mapPreset: "nevaris",
      heroName: "Vierbreena",
      desc: "Campagne principale — Vierbreena « La Cendreuse » à Val-du-Roi (An 1079).",
      createdAt: 1700000000000,
      lastPlayedAt: Date.now(),
      isCanon: true
    };
  }

  function safeJson(str, fallback = null) {
    try {
      const v = JSON.parse(str);
      return v !== null && v !== undefined ? v : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function loadRegistry() {
    const raw = safeJson(RAW.getItem(REGISTRY_KEY), null);
    const deletedIds = (raw && raw.deletedIds && typeof raw.deletedIds === "object") ? { ...raw.deletedIds } : {};
    let list = (raw && Array.isArray(raw.instances))
      ? raw.instances.filter(x => x && x.id && (x.id === DEFAULT_ID || !deletedIds[x.id]))
      : [];
    if (!list.some(x => x.id === DEFAULT_ID)) {
      list.unshift(makeDefaultInstance());
      const reg = { version: 1, instances: list, deletedIds };
      RAW.setItem(REGISTRY_KEY, JSON.stringify(reg));
      return reg;
    }
    return { version: 1, instances: list, deletedIds };
  }

  function saveRegistry(reg, notifySync = true) {
    const str = JSON.stringify(reg);
    RAW.setItem(REGISTRY_KEY, str);
    if (notifySync && typeof window.__nevarisSyncHook === "function") {
      window.__nevarisSyncHook(REGISTRY_KEY, str);
    }
  }

  // Initialiser le registre dès le chargement
  let registry = loadRegistry();

  // Permettre ?instance=<id> dans l'URL
  let activeId = RAW.getItem(ACTIVE_KEY) || DEFAULT_ID;
  try {
    const urlId = new URLSearchParams(location.search).get("instance");
    if (urlId && registry.instances.some(x => x.id === urlId)) {
      activeId = urlId;
      RAW.setItem(ACTIVE_KEY, activeId);
      markSessionLaunched();
    }
  } catch (e) {}

  // Au lancement de l'application (nouvelle session), toujours ouvrir sur l'accueil (index.html)
  // pour choisir l'instance RP AVANT d'afficher les pages (fonctionne aussi via OTA sur anciens APK !)
  try {
    const p = decodeURIComponent((location && location.pathname) || "").toLowerCase();
    const isHome = p === "/" || p === "" || p.endsWith("/index.html") || p.endsWith("index.html");
    const isMobileSetup = p.endsWith("/mobile.html") || p.endsWith("mobile.html");
    if (!isHome && !isMobileSetup && !isSessionLaunched() && typeof location.replace === "function") {
      try {
        const targetPage = (location.pathname || "").split("/").pop() || "";
        if (targetPage && targetPage.toLowerCase() !== "index.html") {
          sessionStorage.setItem(NEXT_URL_KEY, targetPage + (location.search || ""));
        }
      } catch (e2) {}
      location.replace("index.html");
    }
  } catch (e) {}

  if (!registry.instances.some(x => x.id === activeId)) {
    activeId = DEFAULT_ID;
    RAW.setItem(ACTIVE_KEY, activeId);
  }

  function prefixFor(id) {
    return (!id || id === DEFAULT_ID) ? "" : `inst_${id}__`;
  }

  function resolveKey(logicalKey, id = activeId) {
    if (!CAMPAIGN_KEY_SET.has(logicalKey)) return logicalKey;
    return prefixFor(id) + logicalKey;
  }

  function parseRawKey(rawKey) {
    if (rawKey === REGISTRY_KEY) return { instanceId: null, logicalKey: REGISTRY_KEY, isCampaign: false };
    if (CAMPAIGN_KEY_SET.has(rawKey)) return { instanceId: DEFAULT_ID, logicalKey: rawKey, isCampaign: true };
    if (rawKey && rawKey.startsWith("inst_")) {
      const sep = rawKey.indexOf("__");
      if (sep > 5) {
        const instId = rawKey.slice(5, sep);
        const lKey = rawKey.slice(sep + 2);
        if (CAMPAIGN_KEY_SET.has(lKey)) {
          return { instanceId: instId, logicalKey: lKey, isCampaign: true };
        }
      }
    }
    return { instanceId: null, logicalKey: rawKey, isCampaign: false };
  }

  function isSyncableRawKey(rawKey) {
    if (rawKey === REGISTRY_KEY) return true;
    const parsed = parseRawKey(rawKey);
    if (!parsed.isCampaign || parsed.logicalKey === "pts") return false;
    if (parsed.instanceId && parsed.instanceId !== DEFAULT_ID) {
      if (registry.deletedIds && registry.deletedIds[parsed.instanceId]) return false;
    }
    return true;
  }

  function getAllSyncRawKeys() {
    registry = loadRegistry();
    const out = [REGISTRY_KEY];
    const seen = new Set(out);
    for (const inst of registry.instances) {
      const pref = prefixFor(inst.id);
      for (const ck of CAMPAIGN_KEYS) {
        if (ck === "pts") continue;
        const rk = pref + ck;
        if (!seen.has(rk)) {
          seen.add(rk);
          out.push(rk);
        }
      }
    }
    return out;
  }

  // Interception transparente de localStorage pour les 12 clés de campagne
  Storage.prototype.getItem = function (key) {
    if (this === window.localStorage && CAMPAIGN_KEY_SET.has(key)) {
      return nativeGet.call(this, resolveKey(key, activeId));
    }
    return nativeGet.call(this, key);
  };

  Storage.prototype.setItem = function (key, value) {
    if (this === window.localStorage) {
      const rawKey = CAMPAIGN_KEY_SET.has(key) ? resolveKey(key, activeId) : key;
      const strVal = String(value);
      safeNativeSet(this, rawKey, strVal);
      if (typeof window.__nevarisSyncHook === "function" && isSyncableRawKey(rawKey)) {
        window.__nevarisSyncHook(rawKey, strVal);
      }
      return;
    }
    return safeNativeSet(this, key, value);
  };

  Storage.prototype.removeItem = function (key) {
    if (this === window.localStorage && CAMPAIGN_KEY_SET.has(key)) {
      return nativeRemove.call(this, resolveKey(key, activeId));
    }
    return nativeRemove.call(this, key);
  };

  // Isolation stricte des événements cross-tab `storage` (empêche la corruption inter-campagnes !)
  if (typeof window.addEventListener === "function") {
    window.addEventListener("storage", e => {
      if (!e || !e.key || !e.storageArea) return;
      if (e.key === REGISTRY_KEY) {
        registry = loadRegistry();
        return;
      }
      if (e.key === ACTIVE_KEY) {
        registry = loadRegistry();
        if (e.newValue && registry.instances.some(x => x.id === e.newValue)) {
          activeId = e.newValue;
        }
        return;
      }
      const p = parseRawKey(e.key);
      if (!p.isCampaign) return;
      e.stopImmediatePropagation();
      if (p.instanceId === activeId) {
        try {
          window.dispatchEvent(new StorageEvent("storage", {
            key: p.logicalKey,
            newValue: e.newValue,
            oldValue: e.oldValue
          }));
        } catch (err) {
          const ev = document.createEvent("Event");
          ev.initEvent("storage", false, false);
          ev.key = p.logicalKey;
          ev.newValue = e.newValue;
          window.dispatchEvent(ev);
        }
      }
    }, true);
  }

  function getActiveInstance() {
    registry = loadRegistry();
    return registry.instances.find(x => x.id === activeId) || registry.instances[0] || makeDefaultInstance();
  }

  function isCanonVierbreena() {
    return activeId === DEFAULT_ID;
  }

  function setActive(id) {
    registry = loadRegistry();
    const target = registry.instances.find(x => x.id === id);
    if (!target) return false;
    activeId = id;
    RAW.setItem(ACTIVE_KEY, activeId);
    target.lastPlayedAt = Date.now();
    saveRegistry(registry, true);
    return true;
  }

  function slugify(s) {
    return String(s || "rp")
      .toLowerCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 18) || "rp";
  }

  function writeRawCampaignKey(instId, logicalKey, objOrStr) {
    const rk = resolveKey(logicalKey, instId);
    const val = typeof objOrStr === "string" ? objOrStr : JSON.stringify(objOrStr);
    RAW.setItem(rk, val);
    if (typeof window.__nevarisSyncHook === "function") {
      window.__nevarisSyncHook(rk, val);
    }
  }

  function createInstance(opts = {}) {
    registry = loadRegistry();
    const name = String(opts.name || "").trim() || "Nouvelle Partie RP";
    const id = "rp_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
    const hero = String(opts.heroName || "").trim() || "Aventurier";
    const mapPreset = opts.mapPreset === "blank" ? "blank" : "nevaris";
    const icon = opts.icon || "⚔️";
    const color = sanitizeColor(opts.color, "#14b8a6");
    const desc = String(opts.desc || "").trim();
    const universe = String(opts.universe || "").trim() || (mapPreset === "blank" ? "Monde personnalisé" : "Névaris");

    const meta = {
      id,
      name,
      icon,
      color,
      universe,
      mapPreset,
      heroName: hero,
      desc,
      createdAt: Date.now(),
      lastPlayedAt: Date.now(),
      isCanon: false
    };

    if (opts.duplicateFromId && registry.instances.some(x => x.id === opts.duplicateFromId)) {
      const srcId = opts.duplicateFromId;
      for (const ck of CAMPAIGN_KEYS) {
        if (ck === "pts") continue;
        const srcVal = RAW.getItem(resolveKey(ck, srcId));
        if (srcVal !== null) {
          if (ck === "nevaris_dice_room_v1") {
            const roomCode = "rp-" + slugify(name) + "-" + Math.floor(1000 + Math.random() * 9000);
            writeRawCampaignKey(id, ck, { room: roomCode, enabled: true });
          } else {
            writeRawCampaignKey(id, ck, srcVal);
          }
        }
      }
    } else {
      const heroCharId = "char_" + id + "_1";
      const roomCode = "rp-" + slugify(name) + "-" + Math.floor(1000 + Math.random() * 9000);
      const startState = {
        attrs: ["Force", "Dextérité", "Constitution", "Charisme", "Perception", "Culture", "Santé", "Chance", "Harmonie"],
        combos: [
          { nom: "Réflexe", a: ["Dextérité", "Perception"] },
          { nom: "Débats et négociations", a: ["Charisme", "Culture"] },
          { nom: "Magie", a: ["Dextérité", "Culture", "Harmonie"] }
        ],
        max: { Harmonie: 50 },
        profiles: {
          [hero]: {
            Force: "10", Dextérité: "10", Constitution: "10", Charisme: "10",
            Perception: "10", Culture: "10", Santé: "10", Chance: "10", Harmonie: "0"
          }
        },
        cur: hero
      };
      const startChar = {
        id: heroCharId,
        diceProfile: hero,
        name: hero,
        age: "",
        race: "",
        status: "",
        faction: "",
        location: mapPreset === "blank" ? "À découvrir" : "Névaris",
        money: "0 Cronus",
        appearance: "",
        traits: [],
        attrs: [
          { name: "Force", val: 10, max: 20 },
          { name: "Dextérité", val: 10, max: 20 },
          { name: "Constitution", val: 10, max: 20 },
          { name: "Charisme", val: 10, max: 20 },
          { name: "Perception", val: 10, max: 20 },
          { name: "Culture", val: 10, max: 20 },
          { name: "Santé", val: 10, max: 20 },
          { name: "Chance", val: 10, max: 20 },
          { name: "Harmonie", val: 0, max: 50 }
        ],
        masks: [],
        details: [
          { title: "📜 Histoire & Objectifs", content: desc ? "• " + desc : "" }
        ],
        updatedAt: Date.now()
      };
      const startAccount = {
        seedVersion: 1,
        lastFileSig: "",
        lastFileAccounts: [],
        accounts: [{
          id: heroCharId,
          name: hero,
          coins: { cronus: 0, cuivre: 0, bronze: 0 },
          moneyNotes: "",
          items: [],
          transactions: [],
          obligations: []
        }],
        currentId: heroCharId
      };

      writeRawCampaignKey(id, "state", startState);
      writeRawCampaignKey(id, "nevaris_characters_v1", { chars: [startChar], currentId: heroCharId });
      writeRawCampaignKey(id, "nevaris_accounts_v1", startAccount);
      writeRawCampaignKey(id, "nevaris_world_v1", { year: 1079, day: 1, hour: 10, weather: "clair", seleneOffset: 10, nyxOffset: 4 });
      writeRawCampaignKey(id, "nevaris_journal_v1", { npcs: [], quests: [], links: [] });
      writeRawCampaignKey(id, "nevaris_chronicle_v1", [{
        id: "ch_" + Date.now(),
        date: "An 1079 • Jour 1",
        title: `Début de la partie : ${name}`,
        place: universe,
        tag: "🎭 Intrigue",
        npcs: hero,
        desc: desc || "Ouverture de cette nouvelle campagne de roleplay."
      }]);
      writeRawCampaignKey(id, "nevaris_map_v1", {
        version: 2,
        atlasEnabled: mapPreset !== "blank",
        hiddenAtlasIds: [],
        items: []
      });
      writeRawCampaignKey(id, "nevaris_dice_room_v1", { room: roomCode, enabled: true });
      writeRawCampaignKey(id, "nevaris_dice_rolls_v1", []);
      writeRawCampaignKey(id, "nevaris_notes_v1", "");
      writeRawCampaignKey(id, "nevaris_grimoire_v1", []);
      writeRawCampaignKey(id, "nevaris_fav_names", []);
    }

    registry.instances.push(meta);
    saveRegistry(registry, true);
    return meta;
  }

  function updateInstance(id, patch = {}) {
    registry = loadRegistry();
    const target = registry.instances.find(x => x.id === id);
    if (!target) return null;
    if (typeof patch.name === "string" && patch.name.trim()) target.name = patch.name.trim();
    if (typeof patch.icon === "string" && patch.icon.trim()) target.icon = patch.icon.trim();
    if (typeof patch.color === "string" && patch.color.trim()) target.color = sanitizeColor(patch.color, target.color || "#8a5cf5");
    if (typeof patch.desc === "string") target.desc = patch.desc.trim();
    if (typeof patch.universe === "string" && patch.universe.trim()) target.universe = patch.universe.trim();
    saveRegistry(registry, true);
    return target;
  }

  function deleteInstance(id) {
    registry = loadRegistry();
    if (registry.instances.length <= 1) return false;
    if (id === DEFAULT_ID) return false; // Protège la campagne canonique Nevaris - Vierbreena
    const idx = registry.instances.findIndex(x => x.id === id);
    if (idx === -1) return false;
    registry.instances.splice(idx, 1);
    registry.deletedIds = registry.deletedIds || {};
    registry.deletedIds[id] = Date.now();
    for (const ck of CAMPAIGN_KEYS) {
      const rk = resolveKey(ck, id);
      RAW.removeItem(rk);
      RAW.removeItem("__backup_" + rk);
      if (ck !== "pts" && typeof window.__nevarisSyncHook === "function") {
        window.__nevarisSyncHook(rk, null);
      }
    }
    if (activeId === id) {
      activeId = registry.instances[0].id;
      RAW.setItem(ACTIVE_KEY, activeId);
    }
    saveRegistry(registry, true);
    return true;
  }

  function exportInstance(id) {
    registry = loadRegistry();
    const meta = registry.instances.find(x => x.id === id);
    if (!meta) return null;
    const data = {};
    for (const ck of CAMPAIGN_KEYS) {
      if (ck === "pts") continue;
      const v = RAW.getItem(resolveKey(ck, id));
      if (v !== null) data[ck] = v;
    }
    return { format: "nevaris_instance_v1", exportedAt: Date.now(), meta, data };
  }

  function importInstance(pkg) {
    if (!pkg || pkg.format !== "nevaris_instance_v1" || !pkg.meta || !pkg.data) return null;
    registry = loadRegistry();
    const id = "rp_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
    const cleanName = String(pkg.meta.name || "Partie importée").trim() || "Partie importée";
    const meta = {
      id,
      name: cleanName,
      icon: String(pkg.meta.icon || "⚔️").slice(0, 6),
      color: sanitizeColor(pkg.meta.color, "#8a5cf5"),
      universe: String(pkg.meta.universe || "Névaris").trim(),
      mapPreset: pkg.meta.mapPreset === "blank" ? "blank" : "nevaris",
      heroName: String(pkg.meta.heroName || "Aventurier").trim(),
      desc: String(pkg.meta.desc || "").trim(),
      createdAt: Number(pkg.meta.createdAt) || Date.now(),
      lastPlayedAt: Date.now(),
      isCanon: false
    };
    for (const ck of CAMPAIGN_KEYS) {
      if (ck === "pts") continue;
      if (ck === "nevaris_dice_room_v1") {
        const roomCode = "rp-" + slugify(cleanName) + "-" + Math.floor(1000 + Math.random() * 9000);
        writeRawCampaignKey(id, ck, { room: roomCode, enabled: true });
      } else if (typeof pkg.data[ck] === "string") {
        writeRawCampaignKey(id, ck, pkg.data[ck]);
      }
    }
    registry.instances.push(meta);
    saveRegistry(registry, true);
    return meta;
  }

  function loadJournalSafe() {
    const raw = safeJson(window.localStorage.getItem("nevaris_journal_v1"), null);
    if (raw && Array.isArray(raw.npcs)) {
      if (!Array.isArray(raw.quests)) raw.quests = [];
      if (!Array.isArray(raw.links)) raw.links = [];
      return raw;
    }
    if (isCanonVierbreena()) {
      return JSON.parse(JSON.stringify(CANON_STARTER_JOURNAL));
    }
    return { npcs: [], quests: [], links: [] };
  }

  function reloadActive() {
    registry = loadRegistry();
    const stored = RAW.getItem(ACTIVE_KEY);
    if (stored && registry.instances.some(x => x.id === stored)) {
      activeId = stored;
    } else if (!registry.instances.some(x => x.id === activeId)) {
      activeId = DEFAULT_ID;
    }
    return activeId;
  }

  function getInstanceStats(id) {
    const st = safeJson(RAW.getItem(resolveKey("state", id)), null);
    const ch = safeJson(RAW.getItem(resolveKey("nevaris_characters_v1", id)), null);
    const ac = safeJson(RAW.getItem(resolveKey("nevaris_accounts_v1", id)), null);
    const wd = safeJson(RAW.getItem(resolveKey("nevaris_world_v1", id)), null);
    const jn = safeJson(RAW.getItem(resolveKey("nevaris_journal_v1", id)), null);
    const mp = safeJson(RAW.getItem(resolveKey("nevaris_map_v1", id)), null);

    const charCount = (ch && Array.isArray(ch.chars)) ? ch.chars.length : (st && st.profiles ? Object.keys(st.profiles).length : 0);
    const activeHero = (st && st.cur) || (ch && ch.chars && ch.chars[0] && ch.chars[0].name) || (id === DEFAULT_ID ? "Vierbreena" : "—");
    let cashCu = 0;
    const accSrc = (ac && Array.isArray(ac.accounts) && ac.accounts.length)
      ? ac
      : (id === DEFAULT_ID && typeof window !== "undefined" && window.__NEVARIS_COMPTES_PAYLOAD__ && Array.isArray(window.__NEVARIS_COMPTES_PAYLOAD__.accounts)
          ? { accounts: window.__NEVARIS_COMPTES_PAYLOAD__.accounts, currentId: window.__NEVARIS_COMPTES_PAYLOAD__.accounts[0] && window.__NEVARIS_COMPTES_PAYLOAD__.accounts[0].id }
          : null);
    if (accSrc && Array.isArray(accSrc.accounts) && accSrc.accounts.length) {
      const curAcc = accSrc.accounts.find(a => a.id === accSrc.currentId) || accSrc.accounts[0];
      if (curAcc && curAcc.coins) {
        const rates = { cronus: 10, cuivre: 1, bronze: 0.01, fer: 10, etain: 100, argent: 1000, electrum: 10000, or: 100000, kiro: 5, rime: 4, smerem: 6 };
        cashCu = Object.entries(curAcc.coins).reduce((s, [k, v]) => s + (Number(v) || 0) * (rates[k] || 0), 0);
      }
    }
    const day = (wd && wd.day) || 1;
    const year = (wd && wd.year) || 1079;
    const hour = (wd && typeof wd.hour === "number") ? wd.hour : 20;
    const npcs = (jn && Array.isArray(jn.npcs)) ? jn.npcs.length : (id === DEFAULT_ID ? 6 : 0);
    const openQuests = (jn && Array.isArray(jn.quests)) ? jn.quests.filter(q => q.status === "open").length : (id === DEFAULT_ID ? 2 : 0);
    const atlasEnabled = mp ? mp.atlasEnabled !== false : true;

    return { charCount, activeHero, cashCu: Math.round(cashCu), year, day, hour, npcs, openQuests, atlasEnabled };
  }

  window.NevarisInstances = {
    REGISTRY_KEY,
    ACTIVE_KEY,
    DEFAULT_ID,
    CAMPAIGN_KEYS,
    RAW,
    getAll: () => loadRegistry().instances,
    getActiveId: () => activeId,
    getActive: getActiveInstance,
    isCanonVierbreena,
    prefixFor,
    resolveKey,
    parseRawKey,
    isSyncableRawKey,
    getAllSyncRawKeys,
    setActive,
    createInstance,
    updateInstance,
    deleteInstance,
    exportInstance,
    importInstance,
    getInstanceStats,
    isSessionLaunched,
    markSessionLaunched,
    consumeNextUrl,
    sanitizeColor,
    CANON_STARTER_JOURNAL,
    loadJournalSafe,
    reloadActive,
    reloadRegistry: () => { registry = loadRegistry(); return registry.instances; }
  };
})();

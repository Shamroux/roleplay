// Moteur PWA & Mobile UX Névaris : Interface épurée téléphone/tablette + Synchro Wi-Fi NON-DESTRUCTIVE PC <-> Android
(function () {
  const SYNC_KEYS = [
    "state",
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
  const WORLD_KEY = "nevaris_world_v1";
  const NOTES_KEY = "nevaris_notes_v1";
  const THEME_KEY = "nevaris_theme";
  const COIN_SFX_KEY = "nevaris_coin_sfx";
  const AMB_VOL_KEY = "nevaris_amb_vol";
  const DIRTY_KEYS_STORAGE = "__nevaris_dirty_keys__";
  const ROOM_KEY = "nevaris_dice_room_v1";
  const ROLLS_KEY = "nevaris_dice_rolls_v1";
  const DEFAULT_DICE_ROOM = "nevaris-7429";
  const ALLOWED_ROLL_CLS = new Set(["", "crit", "ok", "ko", "fail"]);
  const MY_SENDER_ID = "dev_" + Math.random().toString(36).slice(2, 10) + "_" + Date.now().toString(36);

  function copyTextSafe(text) {
    const str = String(text ?? "");
    const fallback = () => {
      try {
        const ta = document.createElement("textarea");
        ta.value = str;
        ta.setAttribute("readonly", "");
        ta.style.cssText = "position:fixed;top:-9999px;left:-9999px;opacity:0;";
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, str.length);
        const ok = document.execCommand("copy");
        ta.remove();
        return ok;
      } catch (e) {
        return false;
      }
    };
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(str).then(() => true).catch(() => fallback());
    }
    return Promise.resolve(fallback());
  }
  window.NevarisUtils = { copyText: copyTextSafe };
  const IS_HTTP = location.protocol === "http:" || location.protocol === "https:";
  const IS_NATIVE = !!(window.NevarisNative && typeof window.NevarisNative.isNativeApp === "function");
  if (IS_NATIVE) document.documentElement.classList.add("nevaris-native-app");
  const API_BASE = IS_HTTP ? "" : "http://127.0.0.1:8765";
  const META_KEY = "__nevaris_sync_version__";

  const PAGE = (() => {
    const p = decodeURIComponent(location.pathname || "").toLowerCase();
    if (p.includes("comptes")) return "comptes";
    if (p.includes("personnages")) return "personnages";
    if (p.includes("lancer_de_d")) return "des";
    if (p.includes("generateur_noms")) return "noms";
    if (p.includes("univers")) return "univers";
    if (p.includes("carte")) return "carte";
    if (p.includes("index") || p === "/" || p === "") return "index";
    if (p.includes("mobile")) return "mobile";
    return "other";
  })();
  document.documentElement.classList.add("page-" + PAGE);

  function isMobileViewport() {
    if (IS_NATIVE) return true;
    if (window.matchMedia("(display-mode: standalone)").matches && window.innerWidth <= 960) return true;
    if (window.innerWidth <= 720) return true;
    if (window.innerWidth <= 920 && window.matchMedia("(pointer: coarse)").matches) return true;
    return false;
  }

  function updateMobileClass() {
    const mob = isMobileViewport();
    document.documentElement.classList.toggle("nevaris-mobile", mob);
    syncNavLabels(mob);
  }

  // 1. Barre de navigation (icône + libellé court en bas sur mobile)
  const NAV_LABELS = {
    "index": ["🏠", "Parties"],
    "lancer_de_d": ["🎲", "Dés"],
    "personnages": ["📖", "Persos"],
    "comptes": ["💰", "Comptes"],
    "carte": ["🗺️", "Carte"],
    "univers": ["✨", "Univers"],
    "generateur_noms": ["📜", "Noms"]
  };

  function syncNavLabels(isMob) {
    document.querySelectorAll("nav.topnav a").forEach(a => {
      const href = decodeURIComponent(a.getAttribute("href") || "").toLowerCase();
      if (!a.dataset.fullText) a.dataset.fullText = a.textContent.trim();
      if (isMob) {
        for (const [key, [ico, label]] of Object.entries(NAV_LABELS)) {
          if (href.includes(key)) {
            a.innerHTML = `<span class="nav-ico">${ico}</span><span class="nav-txt">${label}</span>`;
            break;
          }
        }
      } else {
        a.textContent = a.dataset.fullText;
      }
    });
  }

  // 2. Barre flottante PC + En-tête mobile 1 ligne + Tiroir Outils
  let pcSyncPill = null;
  let pcRoomPill = null;
  let mobSyncPill = null;
  let mobRoomPill = null;
  let installBtn = null;
  let deferredPrompt = null;

  function setSyncState(cls, text) {
    if (pcSyncPill) {
      pcSyncPill.className = "pwa-fab " + cls;
      pcSyncPill.textContent = text;
    }
    if (mobSyncPill) {
      mobSyncPill.className = "m-icon-btn " + cls;
      const icon = text.includes("✅") ? "✅"
        : text.includes("✨") ? "✨"
        : cls === "online" ? "📡"
        : cls === "syncing" ? "⏳"
        : "📴";
      mobSyncPill.textContent = icon;
      mobSyncPill.title = text;
    }
  }

  function createPwaBar() {
    if (document.getElementById("nevarisPwaBar")) return;
    const bar = document.createElement("div");
    bar.id = "nevarisPwaBar";

    pcSyncPill = document.createElement("button");
    pcSyncPill.type = "button";
    pcSyncPill.className = "pwa-fab offline";
    pcSyncPill.textContent = "📡 Sync...";
    pcSyncPill.title = "Synchronisation Wi-Fi PC ↔ Android (cliquer pour envoyer les données)";
    pcSyncPill.onclick = () => forcePushAllLocal();

    pcRoomPill = document.createElement("button");
    pcRoomPill.type = "button";
    pcRoomPill.className = "pwa-fab offline";
    pcRoomPill.textContent = "🌐 Table";
    pcRoomPill.title = "Table de dés partagée en direct (Wi-Fi + Internet 4G/5G)";
    pcRoomPill.onclick = () => window.NevarisDiceSync && window.NevarisDiceSync.openRoomModal();

    const cmdBtn = document.createElement("button");
    cmdBtn.type = "button";
    cmdBtn.className = "pwa-fab";
    cmdBtn.textContent = "🔍";
    cmdBtn.title = "Palette rapide (Ctrl+K) : pages, campagnes, dés, ambiances, thèmes";
    cmdBtn.onclick = () => openCommandPalette();

    const rpBtn = document.createElement("button");
    rpBtn.type = "button";
    rpBtn.className = "pwa-fab";
    rpBtn.id = "rpClockMini";
    rpBtn.textContent = "🌙 Outils RP";
    rpBtn.title = "Horloge & Lunes (Séléné/Nyx), Ambiances sonores, Bloc-Notes & Thèmes";
    rpBtn.onclick = () => window.NevarisRP && window.NevarisRP.openDrawer("world");

    const mobileLink = IS_NATIVE ? document.createElement("button") : document.createElement("a");
    mobileLink.className = "pwa-fab";
    if (IS_NATIVE) {
      mobileLink.type = "button";
      mobileLink.textContent = "⚙️ PC";
      mobileLink.onclick = () => window.NevarisNative.openServerSettings();
    } else {
      mobileLink.href = IS_HTTP ? "mobile.html" : "http://localhost:8765/mobile.html";
      mobileLink.textContent = "📱 QR";
    }

    installBtn = document.createElement("button");
    installBtn.type = "button";
    installBtn.className = "pwa-fab install";
    installBtn.textContent = "📲 Installer";
    installBtn.style.display = "none";
    installBtn.onclick = async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      try { await deferredPrompt.userChoice; } catch (e) {}
      deferredPrompt = null;
      installBtn.style.display = "none";
    };

    bar.append(cmdBtn, rpBtn, pcRoomPill, pcSyncPill, mobileLink, installBtn);
    document.body.appendChild(bar);
  }

  // 3. Construction de l'interface mobile simplifiée (active uniquement en mode mobile)
  function buildMobileTopbar(titleText, extraHeaderBtns = [], onEditToggle = null) {
    if (document.getElementById("mTopbar")) return null;
    const top = document.createElement("div");
    top.id = "mTopbar";
    top.className = "m-topbar m-only";

    const title = document.createElement("div");
    title.className = "m-topbar-title";
    title.textContent = titleText;

    const actions = document.createElement("div");
    actions.className = "m-topbar-actions";

    if (onEditToggle) {
      const ed = document.createElement("button");
      ed.type = "button";
      ed.className = "m-icon-btn";
      ed.textContent = "✏️";
      ed.title = "Afficher/masquer les croix de suppression des jets";
      ed.onclick = () => {
        const active = onEditToggle();
        ed.classList.toggle("active", active);
      };
      actions.appendChild(ed);
    }

    if (PAGE === "des") {
      mobRoomPill = document.createElement("button");
      mobRoomPill.type = "button";
      mobRoomPill.className = "m-icon-btn offline";
      mobRoomPill.textContent = "🌐";
      mobRoomPill.title = "Table de dés partagée en direct (Wi-Fi + Internet)";
      mobRoomPill.onclick = () => window.NevarisDiceSync && window.NevarisDiceSync.openRoomModal();
      actions.appendChild(mobRoomPill);
    }

    const cmdMobBtn = document.createElement("button");
    cmdMobBtn.type = "button";
    cmdMobBtn.className = "m-icon-btn";
    cmdMobBtn.textContent = "🔍";
    cmdMobBtn.title = "Palette rapide";
    cmdMobBtn.onclick = () => openCommandPalette();
    actions.appendChild(cmdMobBtn);

    const rpMobBtn = document.createElement("button");
    rpMobBtn.type = "button";
    rpMobBtn.id = "rpClockMobMini";
    rpMobBtn.className = "m-icon-btn";
    rpMobBtn.textContent = "🌙";
    rpMobBtn.title = "Outils RP : Lunes, Ambiance sonore, Notes & Thèmes";
    rpMobBtn.onclick = () => window.NevarisRP && window.NevarisRP.openDrawer("world");
    actions.appendChild(rpMobBtn);

    mobSyncPill = document.createElement("button");
    mobSyncPill.type = "button";
    mobSyncPill.className = "m-icon-btn offline";
    mobSyncPill.textContent = "📡";
    mobSyncPill.title = "Forcer la synchronisation Wi-Fi";
    mobSyncPill.onclick = () => forcePushAllLocal();
    actions.appendChild(mobSyncPill);

    if (IS_NATIVE) {
      const cfg = document.createElement("button");
      cfg.type = "button";
      cfg.className = "m-icon-btn";
      cfg.textContent = "⚙️";
      cfg.title = "Adresse IP du serveur PC";
      cfg.onclick = () => window.NevarisNative.openServerSettings();
      actions.appendChild(cfg);
    }

    let drawer = null;
    const allDrawerBtns = [
      ...extraHeaderBtns,
      { label: "📜 Générateur de Noms", action: () => { location.href = "generateur_noms.html"; } }
    ];
    if (IS_NATIVE && typeof window.NevarisNative.checkForUpdatesInteractive === "function") {
      allDrawerBtns.push({
        label: "🔄 Vérifier mises à jour",
        action: () => window.NevarisNative.checkForUpdatesInteractive()
      });
    }
    if (allDrawerBtns.length) {
      drawer = document.createElement("div");
      drawer.className = "m-tools-drawer";
      allDrawerBtns.forEach(item => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = item.label;
        if (item.danger) b.classList.add("danger");
        b.onclick = () => {
          item.action();
          drawer.classList.remove("open");
          moreBtn.classList.remove("active");
        };
        drawer.appendChild(b);
      });

      const moreBtn = document.createElement("button");
      moreBtn.type = "button";
      moreBtn.className = "m-icon-btn";
      moreBtn.textContent = "⋯";
      moreBtn.title = "Plus d'outils";
      moreBtn.onclick = () => {
        drawer.classList.toggle("open");
        moreBtn.classList.toggle("active", drawer.classList.contains("open"));
      };
      actions.appendChild(moreBtn);
    }

    top.append(title, actions);
    document.body.prepend(top);
    if (drawer) top.insertAdjacentElement("afterend", drawer);
    return { top, drawer };
  }

  // Sélecteur de personnage compact en 1 ligne (miroir de #charList, sans bouton 🗑️ accidentel)
  function buildMobileCharSwitcher(anchorEl, newBtnId) {
    const charList = document.getElementById("charList");
    if (!charList || !anchorEl) return null;

    const wrap = document.createElement("div");
    wrap.className = "m-char-switcher m-only";

    const ico = document.createElement("span");
    ico.textContent = "👤";
    ico.style.fontSize = "1.05rem";

    const sel = document.createElement("select");
    sel.setAttribute("aria-label", "Choisir un personnage");

    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "small";
    addBtn.textContent = "➕";
    addBtn.title = "Nouveau personnage";
    addBtn.onclick = () => document.getElementById(newBtnId)?.click();

    wrap.append(ico, sel, addBtn);
    anchorEl.insertAdjacentElement("afterend", wrap);

    function refreshSelect() {
      const items = [...charList.querySelectorAll("li.char-item")];
      sel.innerHTML = "";
      items.forEach((li, idx) => {
        const nameEl = li.querySelector(".char-name, .char-item-name");
        const wealthEl = li.querySelector(".char-wealth");
        const opt = document.createElement("option");
        opt.value = String(idx);
        const name = nameEl ? nameEl.textContent.trim() : `Perso ${idx + 1}`;
        opt.textContent = wealthEl ? `${name} (${wealthEl.textContent.replace("🪙 ", "").split("(")[0].trim()})` : name;
        if (li.classList.contains("active")) opt.selected = true;
        sel.appendChild(opt);
      });
    }

    sel.onchange = () => {
      const items = [...charList.querySelectorAll("li.char-item")];
      const target = items[Number(sel.value)];
      if (target) target.click();
    };

    const obs = new MutationObserver(muts => {
      const relevant = muts.some(m => {
        if (m.type === "childList") {
          return [...m.addedNodes, ...m.removedNodes].some(n => !(n.nodeType === 1 && n.className && String(n.className).includes("nv-")));
        }
        return m.attributeName === "class" && m.target && m.target.classList && m.target.classList.contains("char-item");
      });
      if (relevant) refreshSelect();
    });
    obs.observe(charList, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    refreshSelect();
    return wrap;
  }

  // Transforme un gros panneau en bloc repliable sur mobile
  function makeMobileCollapsible(panelEl, buttonLabel, startOpen = false) {
    if (!panelEl || panelEl.dataset.mCollapsible) return null;
    panelEl.dataset.mCollapsible = "1";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "m-toggle-form-btn m-only" + (startOpen ? " open" : "");
    const setText = open => {
      btn.innerHTML = `<span>${buttonLabel}</span><span>${open ? "▲" : "▼"}</span>`;
    };
    setText(startOpen);

    panelEl.classList.add("m-collapsible");
    if (startOpen) panelEl.classList.add("open");

    btn.onclick = () => {
      const open = panelEl.classList.toggle("open");
      btn.classList.toggle("open", open);
      setText(open);
    };

    panelEl.parentNode.insertBefore(btn, panelEl);
    return {
      btn,
      open: () => {
        panelEl.classList.add("open");
        btn.classList.add("open");
        setText(true);
      },
      close: () => {
        panelEl.classList.remove("open");
        btn.classList.remove("open");
        setText(false);
      }
    };
  }

  function enhanceComptesMobile() {
    const tools = [
      { label: "🌐 Table de dés en direct", action: () => window.NevarisDiceSync?.openRoomModal() },
      { label: "🔄 Sync Persos", action: () => document.getElementById("pullCharsBtn")?.click() },
      { label: "✏️ Renommer perso", action: () => document.getElementById("renAccBtn")?.click() },
      { label: "📋 Copier Bilan", action: () => document.getElementById("copyMdBtn")?.click() },
      { label: "💾 Exporter JSON", action: () => document.getElementById("exportBtn")?.click() },
      { label: "📂 Importer JSON", action: () => document.getElementById("importBtn")?.click() },
      { label: "🗑️ Supprimer ce compte", danger: true, action: () => document.getElementById("delAccBtn")?.click() }
    ];
    const bar = buildMobileTopbar("💰 Comptes & Biens", tools);
    if (!bar) return;
    buildMobileCharSwitcher(bar.drawer || bar.top, "newAccBtn");

    // Libellés courts sur mobile (onglets + bouton appoint)
    const shortTabs = {
      bourse: "🪙 Bourse",
      biens: "🏠 Biens",
      dettes: "📑 Dettes",
      global: "📊 Tous"
    };
    const normBtn = document.getElementById("normalizeBtn");
    if (normBtn && !normBtn.dataset.fullText) normBtn.dataset.fullText = normBtn.textContent;

    function syncShortLabels() {
      const mob = isMobileViewport();
      document.querySelectorAll(".tab-btn").forEach(b => {
        const k = b.dataset.tab;
        if (shortTabs[k]) {
          if (!b.dataset.fullTab) b.dataset.fullTab = b.textContent;
          b.textContent = mob ? shortTabs[k] : b.dataset.fullTab;
        }
      });
      if (normBtn) {
        normBtn.textContent = mob ? "✨ Appoint" : normBtn.dataset.fullText;
      }
    }
    syncShortLabels();
    window.addEventListener("resize", syncShortLabels);

    // Masquer la création rapide de catégorie sur mobile (garde la liste de biens propre)
    const newCatInput = document.getElementById("newCatInput");
    if (newCatInput && newCatInput.parentElement) {
      newCatInput.parentElement.classList.add("m-hide-mobile");
    }

    // Replier les 3 gros formulaires sur mobile (données visibles immédiatement !)
    const txPanel = document.querySelector("#tab-bourse > section.panel");
    const txCtrl = makeMobileCollapsible(txPanel, "⚡ Encaisser / Dépenser / Transférer", false);
    const txSub = document.getElementById("txSubmitBtn");
    if (txSub && txCtrl) {
      txSub.addEventListener("click", () => {
        setTimeout(() => { if (!document.getElementById("txAmt").value) txCtrl.close(); }, 150);
      });
    }

    const addBienPanel = document.querySelector("#tab-biens > section.panel");
    const bienCtrl = makeMobileCollapsible(addBienPanel, "➕ Ajouter un bien / vêtement", false);
    // Ouvrir automatiquement le formulaire quand on clique sur ✏️ Modifier un bien !
    const itemsList = document.getElementById("itemsList");
    if (itemsList && bienCtrl) {
      itemsList.addEventListener("click", e => {
        const btn = e.target.closest('button[data-act="edit"]');
        if (btn) {
          bienCtrl.open();
          addBienPanel.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });
    }

    const addDebtPanel = document.querySelector("#tab-dettes > section.panel");
    makeMobileCollapsible(addDebtPanel, "➕ Ajouter une dette / revenu", false);

    // Marquer les pièces non nulles pour ne JAMAIS cacher une devise que le perso possède
    const mainCoins = document.getElementById("mainCoins");
    if (mainCoins) {
      const markNonZeroCoins = () => {
        mainCoins.querySelectorAll(".coin-card").forEach(card => {
          const inp = card.querySelector("input");
          const v = inp ? Number(inp.value) || 0 : 0;
          card.classList.toggle("has-val", v !== 0);
        });
      };
      new MutationObserver(markNonZeroCoins).observe(mainCoins, { childList: true });
      mainCoins.addEventListener("input", markNonZeroCoins);
      mainCoins.addEventListener("click", () => setTimeout(markNonZeroCoins, 40));
      markNonZeroCoins();

      if (!document.getElementById("mToggleCoinsBtn")) {
        const btn = document.createElement("button");
        btn.id = "mToggleCoinsBtn";
        btn.type = "button";
        btn.className = "small m-only";
        btn.style.cssText = "width:100%;margin-top:8px;justify-content:center;";
        btn.textContent = "🪙 Autres devises (Fer, Argent, Or, Kiro...)";
        btn.onclick = () => {
          const open = mainCoins.classList.toggle("show-all-coins");
          btn.textContent = open
            ? "▲ Masquer les devises à 0"
            : "🪙 Autres devises (Fer, Argent, Or, Kiro...)";
        };
        mainCoins.insertAdjacentElement("afterend", btn);
      }
    }
  }

  function enhancePersonnagesMobile() {
    const tools = [
      { label: "🌐 Table de dés en direct", action: () => window.NevarisDiceSync?.openRoomModal() },
      { label: "🧠 Importer profils Dés", action: () => document.getElementById("pullDiceBtn")?.click() },
      { label: "🎲 Envoyer vers Dés", action: () => document.getElementById("syncDiceBtn")?.click() },
      { label: "📄 Dupliquer perso", action: () => document.getElementById("dupCharBtn")?.click() },
      { label: "📋 Copier Fiche (MD)", action: () => document.getElementById("copyMdBtn")?.click() },
      { label: "💾 Exporter JSON", action: () => document.getElementById("exportBtn")?.click() },
      { label: "📂 Importer JSON", action: () => document.getElementById("importBtn")?.click() },
      { label: "🗑️ Supprimer ce perso", danger: true, action: () => document.getElementById("delCharBtn")?.click() }
    ];
    const bar = buildMobileTopbar("📖 Fiches Persos", tools);
    if (!bar) return;
    const switcher = buildMobileCharSwitcher(bar.drawer || bar.top, "newCharBtn");

    // 3 onglets propres sur mobile : Identité | Attributs | Détails
    const editor = document.getElementById("editor");
    if (!editor || !switcher) return;
    const sections = [...editor.children];
    // sections[0]=Identité, sections[1]=grid-2 (Physique+Traits), sections[2]=Attributs, sections[3]=Détails
    if (sections.length < 4) return;

    const subtabs = document.createElement("div");
    subtabs.className = "m-subtabs m-only";
    const tabs = [
      { id: "id", label: "👤 Identité", show: [0, 1] },
      { id: "attr", label: "📊 Attributs", show: [2] },
      { id: "det", label: "📌 Détails", show: [3] }
    ];
    let curSub = "id";

    function applySubtab() {
      const mob = isMobileViewport();
      tabs.forEach(t => {
        t.btn.classList.toggle("active", t.id === curSub);
      });
      sections.forEach((el, idx) => {
        if (!mob) {
          el.classList.remove("m-page-section-hidden");
        } else {
          const activeTab = tabs.find(t => t.id === curSub);
          el.classList.toggle("m-page-section-hidden", !activeTab.show.includes(idx));
        }
      });
    }

    tabs.forEach(t => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = t.label;
      b.onclick = () => { curSub = t.id; applySubtab(); };
      t.btn = b;
      subtabs.appendChild(b);
    });

    switcher.insertAdjacentElement("afterend", subtabs);
    applySubtab();
    window.addEventListener("resize", applySubtab);
  }

  function enhanceDesMobile() {
    const tools = [
      { label: "🌐 Table de dés en direct", action: () => window.NevarisDiceSync?.openRoomModal() },
      { label: "📄 Dupliquer profil", action: () => document.getElementById("profDup")?.click() },
      { label: "✏️ Renommer profil", action: () => document.getElementById("profRen")?.click() },
      { label: "🗑️ Supprimer profil", danger: true, action: () => document.getElementById("profDel")?.click() }
    ];
    buildMobileTopbar("🎲 Jets de Dé", tools, () => {
      return document.documentElement.classList.toggle("dice-edit-mode");
    });

    // Sur mobile, placer la barre de profil tout en haut (au-dessus du résultat et des boutons de jet) !
    const profBar = document.getElementById("profBar");
    const layout = document.getElementById("layout");
    const left = document.getElementById("left");
    if (profBar && layout && left) {
      function placeProfBar() {
        const portraitStack = isMobileViewport() && window.innerWidth < 860;
        if (portraitStack) {
          if (profBar.parentNode !== layout.parentNode) {
            layout.parentNode.insertBefore(profBar, layout);
          }
        } else {
          if (profBar.parentNode !== left) {
            left.prepend(profBar);
          }
        }
      }
      placeProfBar();
      window.addEventListener("resize", placeProfBar);
    }
  }

  function enhanceNomsMobile() {
    const tools = [
      { label: "🌐 Table de dés en direct", action: () => window.NevarisDiceSync?.openRoomModal() }
    ];
    buildMobileTopbar("📜 Noms de Névaris", tools);
    const leftCards = document.querySelectorAll("#left .card");
    // leftCards[0] = Race & options, leftCards[1] = Contexte + Mots-clés, leftCards[2] = Favoris
    if (leftCards.length >= 2) {
      // Bouton rapide "Générer 8 noms" juste sous Race/Genre pour voir les résultats sans scroller
      const quickGen = document.createElement("button");
      quickGen.type = "button";
      quickGen.className = "m-quick-primary m-only";
      quickGen.textContent = "🎲 Générer 8 noms";
      quickGen.onclick = () => {
        document.getElementById("genBtn")?.click();
        document.getElementById("right")?.scrollIntoView({ behavior: "smooth", block: "start" });
      };
      leftCards[0].insertAdjacentElement("afterend", quickGen);

      makeMobileCollapsible(leftCards[1], "🎯 Contexte & Mots-clés (optionnel)", false);
    }
    if (leftCards.length >= 3) {
      makeMobileCollapsible(leftCards[2], "⭐ Mes favoris sauvegardés", false);
    }
  }

  function enhanceUniversMobile() {
    const tools = [
      { label: "🌐 Table de dés en direct", action: () => window.NevarisDiceSync?.openRoomModal() }
    ];
    buildMobileTopbar("✨ Univers Névaris", tools);
  }

  function enhanceCarteMobile() {
    const tools = [
      { label: "🌐 Table de dés en direct", action: () => window.NevarisDiceSync?.openRoomModal() }
    ];
    buildMobileTopbar("🗺️ Carte du Monde", tools);
  }

  function enhanceIndexMobile() {
    const tools = [
      { label: "🌐 Table de dés en direct", action: () => window.NevarisDiceSync?.openRoomModal() },
      { label: "📱 QR Code & APK", action: () => { location.href = "mobile.html"; } }
    ];
    buildMobileTopbar("🏠 Accueil Névaris", tools);
  }

  function enhanceMobileSetup() {
    buildMobileTopbar("📱 Connexion Mobile", [
      { label: "🏠 Accueil Parties RP", action: () => { if (INST) INST.markSessionLaunched(); location.href = "index.html"; } }
    ]);
  }

  function initMobileEnhancements() {
    updateMobileClass();
    if (PAGE === "comptes") enhanceComptesMobile();
    else if (PAGE === "personnages") enhancePersonnagesMobile();
    else if (PAGE === "des") enhanceDesMobile();
    else if (PAGE === "noms") enhanceNomsMobile();
    else if (PAGE === "univers") enhanceUniversMobile();
    else if (PAGE === "carte") enhanceCarteMobile();
    else if (PAGE === "index") enhanceIndexMobile();
    else if (PAGE === "mobile") enhanceMobileSetup();
    updateMobileClass();
  }

  window.addEventListener("resize", () => {
    updateMobileClass();
    positionInstanceRibbon();
    if (isMobileViewport()) {
      const sAcc = document.getElementById("searchAcc");
      if (sAcc && sAcc.value) { sAcc.value = ""; sAcc.dispatchEvent(new Event("input")); }
      const sChar = document.getElementById("searchChar");
      if (sChar && sChar.value) { sChar.value = ""; sChar.dispatchEvent(new Event("input")); }
    }
  });

  // 4. Service Worker & Installation PWA
  if ("serviceWorker" in navigator && IS_HTTP && !IS_NATIVE) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }

  window.addEventListener("beforeinstallprompt", e => {
    e.preventDefault();
    deferredPrompt = e;
    if (installBtn && !IS_NATIVE) installBtn.style.display = "inline-flex";
  });

  window.addEventListener("appinstalled", () => {
    if (installBtn) installBtn.style.display = "none";
  });

  // 5. Fusion NON-DESTRUCTIVE (ne supprime JAMAIS de personnages ou profils lors d'une synchro)
  function safeJson(str) {
    try { return JSON.parse(str); } catch (e) { return null; }
  }

  function mergeKeyNonDestructive(rawKey, localStr, remoteStr, isFirstSync) {
    if (!localStr) return { merged: remoteStr, pushBack: false };
    if (!remoteStr) return { merged: localStr, pushBack: true };
    if (localStr === remoteStr) return { merged: localStr, pushBack: false };

    const loc = safeJson(localStr);
    const rem = safeJson(remoteStr);
    if (!loc || !rem) return { merged: remoteStr, pushBack: false };

    const INST = window.NevarisInstances;
    const key = INST ? INST.parseRawKey(rawKey).logicalKey : rawKey;

    if (key === "nevaris_instances_v1" && Array.isArray(loc.instances) && Array.isArray(rem.instances)) {
      const deletedIds = { ...(rem.deletedIds || {}), ...(loc.deletedIds || {}) };
      const byId = new Map();
      rem.instances.forEach(x => {
        if (x && x.id && (x.id === "nevaris_vierbreena" || !deletedIds[x.id])) byId.set(x.id, x);
      });
      loc.instances.forEach(x => {
        if (!x || !x.id) return;
        if (x.id !== "nevaris_vierbreena" && deletedIds[x.id]) return;
        const ex = byId.get(x.id);
        if (!ex || (x.lastPlayedAt || 0) > (ex.lastPlayedAt || 0)) byId.set(x.id, x);
      });
      const list = [...byId.values()];
      list.sort((a, b) => (b.isCanon ? 1 : 0) - (a.isCanon ? 1 : 0));
      const out = JSON.stringify({ version: 1, instances: list, deletedIds });
      return { merged: out, pushBack: out !== remoteStr };
    }

    if (key === "state" && loc.profiles && rem.profiles) {
      const locCount = Object.keys(loc.profiles).length;
      const remCount = Object.keys(rem.profiles).length;
      if (isFirstSync || locCount > remCount) {
        const merged = JSON.parse(JSON.stringify(rem));
        merged.attrs = [...new Set([...(rem.attrs || []), ...(loc.attrs || [])])];
        merged.max = { ...(loc.max || {}), ...(rem.max || {}) };
        merged.combos = [...(rem.combos || [])];
        (loc.combos || []).forEach(c => {
          if (!merged.combos.some(x => x.nom === c.nom)) merged.combos.push(c);
        });
        merged.profiles = { ...(rem.profiles || {}) };
        Object.entries(loc.profiles).forEach(([pName, pVals]) => {
          if (!merged.profiles[pName]) {
            merged.profiles[pName] = pVals;
          } else if (isFirstSync && Object.keys(pVals || {}).length > Object.keys(merged.profiles[pName] || {}).length) {
            merged.profiles[pName] = { ...merged.profiles[pName], ...pVals };
          }
        });
        if (loc.cur && merged.profiles[loc.cur]) merged.cur = loc.cur;
        const out = JSON.stringify(merged);
        return { merged: out, pushBack: out !== remoteStr };
      }
    }

    if (key === "nevaris_characters_v1" && Array.isArray(loc.chars) && Array.isArray(rem.chars)) {
      if (isFirstSync || loc.chars.length > rem.chars.length) {
        const merged = JSON.parse(JSON.stringify(rem));
        loc.chars.forEach(lc => {
          const baseName = (lc.name || "").split("«")[0].trim().toLowerCase();
          const idx = merged.chars.findIndex(rc =>
            rc.id === lc.id ||
            (rc.name || "").split("«")[0].trim().toLowerCase() === baseName
          );
          if (idx === -1) merged.chars.push(lc);
          else if (isFirstSync && (lc.updatedAt || 0) > (merged.chars[idx].updatedAt || 0)) merged.chars[idx] = lc;
        });
        const out = JSON.stringify(merged);
        return { merged: out, pushBack: out !== remoteStr };
      }
    }

    if (key === "nevaris_accounts_v1" && Array.isArray(loc.accounts) && Array.isArray(rem.accounts)) {
      if (isFirstSync || loc.accounts.length > rem.accounts.length) {
        const merged = JSON.parse(JSON.stringify(rem));
        loc.accounts.forEach(la => {
          const baseName = (la.name || "").split("«")[0].trim().toLowerCase();
          const exists = merged.accounts.some(ra =>
            ra.id === la.id ||
            (ra.name || "").split("«")[0].trim().toLowerCase() === baseName
          );
          if (!exists) merged.accounts.push(la);
        });
        const out = JSON.stringify(merged);
        return { merged: out, pushBack: out !== remoteStr };
      }
    }

    if (key === "nevaris_fav_names" && Array.isArray(loc) && Array.isArray(rem)) {
      const merged = [...rem];
      loc.forEach(lf => {
        if (!merged.some(rf => rf.name === lf.name)) merged.push(lf);
      });
      const out = JSON.stringify(merged);
      return { merged: out, pushBack: out !== remoteStr };
    }

    if (key === ROLLS_KEY && Array.isArray(loc) && Array.isArray(rem)) {
      const map = new Map();
      [...rem, ...loc].forEach(r => {
        if (r && r.id && !map.has(r.id)) map.set(r.id, r);
      });
      const merged = [...map.values()].sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 20);
      const out = JSON.stringify(merged);
      return { merged: out, pushBack: out !== remoteStr };
    }

    return { merged: remoteStr, pushBack: false };
  }

  // 6. Synchro Wi-Fi bidirectionnelle multi-instances via /api/sync
  const INST = window.NevarisInstances;
  const rawGet = k => (INST ? INST.RAW.getItem(k) : Storage.prototype.getItem.call(localStorage, k));
  const rawSet = (k, v) => (INST ? INST.RAW.setItem(k, v) : Storage.prototype.setItem.call(localStorage, k, v));
  const getDynamicSyncKeys = () => (INST ? INST.getAllSyncRawKeys() : SYNC_KEYS);
  const isRawSyncable = k => (INST ? INST.isSyncableRawKey(k) : SYNC_KEYS.includes(k));

  let serverVersion = Number(rawGet(META_KEY) || "0");
  let applyingRemote = false;
  let pushTimer = null;
  let pendingKeys = {};
  let syncBackoffMs = 2000;
  let syncPollTimer = null;

  function loadDirtyKeys() {
    try {
      const arr = JSON.parse(rawGet(DIRTY_KEYS_STORAGE) || "[]");
      if (Array.isArray(arr)) {
        arr.forEach(k => {
          if (isRawSyncable(k) && !(k in pendingKeys)) {
            const v = rawGet(k);
            if (v !== null) pendingKeys[k] = v;
          }
        });
      }
    } catch (e) {}
  }
  function saveDirtyKeys() {
    try {
      const keys = Object.keys(pendingKeys).filter(k => pendingKeys[k] !== null);
      if (keys.length) rawSet(DIRTY_KEYS_STORAGE, JSON.stringify(keys));
      else if (INST) INST.RAW.removeItem(DIRTY_KEYS_STORAGE);
      else Storage.prototype.removeItem.call(localStorage, DIRTY_KEYS_STORAGE);
    } catch (e) {}
  }
  loadDirtyKeys();

  function queueSyncKey(rawKey, strVal) {
    if (applyingRemote) return;
    if (strVal !== null && !isRawSyncable(rawKey)) return;
    pendingKeys[rawKey] = strVal === null ? null : String(strVal);
    saveDirtyKeys();
    clearTimeout(pushTimer);
    pushTimer = setTimeout(flushPendingToServer, 300);
  }

  if (INST) {
    window.__nevarisSyncHook = queueSyncKey;
  } else {
    const origSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      origSetItem.call(this, key, value);
      if (this === window.localStorage) queueSyncKey(key, value);
    };
  }

  async function flushPendingToServer() {
    const keysToSend = { ...pendingKeys };
    pendingKeys = {};
    if (!Object.keys(keysToSend).length) return true;
    const prevVersion = serverVersion;
    setSyncState("syncing", "📡 ...");
    try {
      const res = await fetch(`${API_BASE}/api/sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json;charset=UTF-8" },
        body: JSON.stringify({ keys: keysToSend })
      });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      saveDirtyKeys();
      syncBackoffMs = 2000;
      if (data && typeof data.version === "number") {
        const missedUpdates = prevVersion > 0 && data.changed && data.version > prevVersion + 1;
        serverVersion = data.version;
        rawSet(META_KEY, String(serverVersion));
        if (missedUpdates) setTimeout(() => pullFromServer(true), 60);
      }
      setSyncState("online", "📡 Sync OK");
      return true;
    } catch (e) {
      pendingKeys = { ...keysToSend, ...pendingKeys };
      saveDirtyKeys();
      syncBackoffMs = Math.min(30000, Math.round(syncBackoffMs * 2));
      setSyncState("offline", "📴 Hors-ligne");
      return false;
    }
  }

  async function forcePushAllLocal() {
    const all = {};
    getDynamicSyncKeys().forEach(k => {
      const v = rawGet(k);
      if (v !== null) all[k] = v;
    });
    if (!Object.keys(all).length) {
      await pullFromServer(true);
      return;
    }
    pendingKeys = { ...all, ...pendingKeys };
    saveDirtyKeys();
    const ok = await flushPendingToServer();
    if (ok) {
      setSyncState("syncing", "✅ OK !");
      setTimeout(() => setSyncState("online", "📡 Sync OK"), 1400);
    }
  }

  function notifyLocalPage(changedRawKeys) {
    const activeInstId = INST ? INST.getActiveId() : null;
    changedRawKeys.forEach(rk => {
      const val = rawGet(rk);
      let logicalKey = rk;
      if (INST) {
        const parsed = INST.parseRawKey(rk);
        if (parsed.isCampaign) {
          if (parsed.instanceId !== activeInstId) return;
          logicalKey = parsed.logicalKey;
        }
      }
      try {
        window.dispatchEvent(new StorageEvent("storage", { key: logicalKey, newValue: val }));
      } catch (e) {
        const ev = document.createEvent("Event");
        ev.initEvent("storage", false, false);
        ev.key = logicalKey;
        ev.newValue = val;
        window.dispatchEvent(ev);
      }
    });
  }

  let pulling = false;
  async function pullFromServer(force = false) {
    if (pulling) return;
    pulling = true;
    try {
      if (Object.keys(pendingKeys).length) {
        const pushed = await flushPendingToServer();
        if (!pushed) return;
      }
      const isFirstSync = serverVersion === 0;
      const sinceParam = force ? -1 : serverVersion;
      const url = `${API_BASE}/api/sync?since=${sinceParam}&t=${Date.now()}`;
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      syncBackoffMs = 2000;

      if (data && (data.empty || data.version === 0)) {
        const initial = {};
        getDynamicSyncKeys().forEach(k => {
          const v = rawGet(k);
          if (v !== null) initial[k] = v;
        });
        if (Object.keys(initial).length) {
          pendingKeys = { ...initial, ...pendingKeys };
          await flushPendingToServer();
        } else {
          setSyncState("online", "📡 Sync OK");
        }
        return;
      }

      if (data && data.changed && data.keys) {
        const changedKeys = [];
        const toPushBack = {};
        applyingRemote = true;
        try {
          const allKeys = new Set(getDynamicSyncKeys());
          Object.keys(data.keys).forEach(rk => { if (isRawSyncable(rk)) allKeys.add(rk); });
          for (const k of allKeys) {
            if (k in pendingKeys) continue; // Ne jamais écraser une édition locale en attente d'envoi
            const localVal = rawGet(k);
            const remoteVal = typeof data.keys[k] === "string" ? data.keys[k] : null;
            if (remoteVal !== null) {
              const { merged, pushBack } = mergeKeyNonDestructive(k, localVal, remoteVal, isFirstSync);
              if (merged !== localVal) {
                const lKey = INST ? INST.parseRawKey(k).logicalKey : k;
                if (localVal !== null && lKey !== ROLLS_KEY) rawSet("__backup_" + k, localVal);
                rawSet(k, merged);
                changedKeys.push(k);
              }
              if (pushBack) toPushBack[k] = merged;
            } else if (localVal !== null) {
              toPushBack[k] = localVal;
            }
          }
          if (INST && changedKeys.includes(INST.REGISTRY_KEY)) INST.reloadRegistry();
          if (typeof data.version === "number") {
            serverVersion = data.version;
            rawSet(META_KEY, String(serverVersion));
          }
        } finally {
          applyingRemote = false;
        }

        if (Object.keys(toPushBack).length) {
          pendingKeys = { ...toPushBack, ...pendingKeys };
          await flushPendingToServer();
        }

        if (changedKeys.length) {
          notifyLocalPage(changedKeys);
          setSyncState("syncing", "✨ Sync !");
          setTimeout(() => setSyncState("online", "📡 Sync OK"), 1400);
        } else {
          setSyncState("online", "📡 Sync OK");
        }
      } else {
        setSyncState("online", "📡 Sync OK");
      }
    } catch (e) {
      syncBackoffMs = Math.min(30000, Math.round(syncBackoffMs * 2));
      setSyncState("offline", "📴 Hors-ligne");
    } finally {
      pulling = false;
    }
  }

  // 7. Synchronisation Temps Réel des Jets de Dés (Wi-Fi Local SSE + Internet 4G/5G ntfy.sh SSE + Bannière)
  const diceListeners = new Set();
  const statusListeners = new Set();
  const seenRollIds = new Set();
  let inetES = null;
  let lanES = null;
  let diceBC = null;
  let inetConnected = false;
  let lanConnected = false;
  let inetOpenedAt = 0;
  let lanOpenedAt = 0;
  let currentTopic = "";
  let toastHideTimer = null;
  let toastAnimTimer = null;

  function sanitizeRoomCode(raw) {
    const clean = String(raw || "")
      .toLowerCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 32);
    return clean || DEFAULT_DICE_ROOM;
  }

  function getRoomConfig() {
    try {
      const saved = JSON.parse(localStorage.getItem(ROOM_KEY) || "null");
      if (saved && typeof saved === "object") {
        return {
          room: sanitizeRoomCode(saved.room || DEFAULT_DICE_ROOM),
          enabled: saved.enabled !== false
        };
      }
    } catch (e) {}
    return { room: DEFAULT_DICE_ROOM, enabled: true };
  }

  function saveRoomConfig(room, enabled) {
    const cfg = { room: sanitizeRoomCode(room), enabled: !!enabled };
    localStorage.setItem(ROOM_KEY, JSON.stringify(cfg));
    connectDiceStreams(true);
    updateDiceStatusUI();
    return cfg;
  }

  function getRollHistory() {
    try {
      const arr = JSON.parse(localStorage.getItem(ROLLS_KEY) || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }

  function storeRollInHistory(roll) {
    if (!roll || !roll.id) return false;
    const list = getRollHistory();
    if (list.some(r => r && r.id === roll.id)) return false;
    list.unshift(roll);
    if (list.length > 20) list.length = 20;
    localStorage.setItem(ROLLS_KEY, JSON.stringify(list));
    return true;
  }

  function getDiceConnectionInfo() {
    const cfg = getRoomConfig();
    if (!cfg.enabled) {
      return { live: false, cls: "offline", short: "⏸️ Privé", full: "⏸️ Partage en pause (jets locaux uniquement)", room: cfg.room, enabled: false };
    }
    if (inetConnected && lanConnected) {
      return { live: true, cls: "online", short: "🟢 En direct", full: "🟢 En direct (Internet 4G/Wi-Fi + PC local)", room: cfg.room, enabled: true };
    }
    if (inetConnected) {
      return { live: true, cls: "online", short: "🟢 Internet", full: "🟢 En direct via Internet (4G/5G / Wi-Fi)", room: cfg.room, enabled: true };
    }
    if (lanConnected) {
      return { live: true, cls: "online", short: "🟢 Wi-Fi", full: "🟢 En direct sur le Wi-Fi local", room: cfg.room, enabled: true };
    }
    return { live: false, cls: "offline", short: "⏳ Connexion...", full: "⏳ Connexion au canal de dés...", room: cfg.room, enabled: true };
  }

  function updateDiceStatusUI() {
    const st = getDiceConnectionInfo();
    if (pcRoomPill) {
      pcRoomPill.className = "pwa-fab " + st.cls;
      pcRoomPill.textContent = st.enabled ? `🌐 ${st.room}` : "🌐 Privé";
      pcRoomPill.title = `${st.full} — Cliquer pour changer le code de table`;
    }
    if (mobRoomPill) {
      mobRoomPill.className = "m-icon-btn " + st.cls;
      mobRoomPill.textContent = st.live ? "🌐" : (st.enabled ? "🌐…" : "⏸️");
    }
    const modalSt = document.getElementById("nrmStatusText");
    if (modalSt) {
      modalSt.textContent = st.full;
      modalSt.className = "nrm-status" + (st.live ? " live" : "");
    }
    statusListeners.forEach(fn => {
      try { fn(st); } catch (e) {}
    });
  }

  function showFloatingRollToast(roll) {
    let el = document.getElementById("nevarisRollToast");
    if (!el) {
      el = document.createElement("div");
      el.id = "nevarisRollToast";
      el.innerHTML = `
        <div class="nrt-val" id="nrtVal">🎲</div>
        <div class="nrt-body" id="nrtBody">
          <div class="nrt-top" id="nrtTop"></div>
          <div class="nrt-main" id="nrtMain"></div>
          <div class="nrt-sub" id="nrtSub"></div>
        </div>
        <button type="button" class="nrt-close" id="nrtClose" title="Fermer">✕</button>
      `;
      document.body.appendChild(el);
      el.querySelector("#nrtClose").onclick = e => {
        e.stopPropagation();
        el.classList.remove("show");
      };
      el.querySelector("#nrtBody").onclick = () => {
        el.classList.remove("show");
        if (PAGE !== "des") location.href = "lancer_de_d%C3%A9.html";
      };
    }

    clearTimeout(toastHideTimer);
    clearInterval(toastAnimTimer);

    const valEl = el.querySelector("#nrtVal");
    const topEl = el.querySelector("#nrtTop");
    const mainEl = el.querySelector("#nrtMain");
    const subEl = el.querySelector("#nrtSub");
    const maxVal = Number(roll.max) || 20;

    el.className = "show";
    topEl.textContent = `🎲 Jet en direct — ${roll.profile || "Joueur"}`;
    mainEl.textContent = `${roll.nom || "Dé"}...`;
    subEl.textContent = "Le dé roule sur la table...";
    valEl.className = "nrt-val rolling";

    let ticks = 0;
    const totalTicks = 11;
    toastAnimTimer = setInterval(() => {
      valEl.textContent = String(Math.floor(Math.random() * (maxVal + 1)));
      ticks++;
      if (ticks >= totalTicks) {
        clearInterval(toastAnimTimer);
        const c = roll.cls || "";
        el.className = "show" + (c ? " st-" + c : "");
        valEl.className = "nrt-val" + (c ? " " + c : "");
        valEl.textContent = String(roll.final);
        void valEl.offsetWidth;
        valEl.classList.add("nv-land");
        mainEl.textContent = `${roll.nom || "Dé"} : ${roll.final}`;
        subEl.textContent = roll.detail || "Résultat reçu en direct";
        if (c === "crit" || c === "fail") {
          try {
            const r = valEl.getBoundingClientRect();
            const glyphs = c === "crit" ? ["✦", "⭐", "✨", "👑"] : ["💥", "💀", "🔥", "⚡"];
            spawnBurstSparks(r.left + r.width / 2, r.top + r.height / 2, glyphs, c === "crit" ? 14 : 10, 95);
          } catch (e) {}
        }
        toastHideTimer = setTimeout(() => {
          el.classList.remove("show");
        }, 6500);
      }
    }, 85);
  }

  function handleIncomingRoll(roll, isLive) {
    if (!roll || typeof roll !== "object" || !roll.id) return;
    const cfg = getRoomConfig();
    if (!cfg.enabled) return;
    if (roll.room && sanitizeRoomCode(roll.room) !== cfg.room) return;
    if (seenRollIds.has(roll.id)) return;
    seenRollIds.add(roll.id);
    if (seenRollIds.size > 120) {
      const first = seenRollIds.values().next().value;
      seenRollIds.delete(first);
    }

    roll = { ...roll, cls: ALLOWED_ROLL_CLS.has(roll.cls) ? roll.cls : "" };
    const fromSelf = roll.senderId === MY_SENDER_ID;
    storeRollInHistory(roll);

    if (!fromSelf) {
      diceListeners.forEach(fn => {
        try { fn(roll, !!isLive); } catch (e) {}
      });
      if (isLive && PAGE !== "des" && PAGE !== "mobile") {
        showFloatingRollToast(roll);
      }
    }
  }

  function closeDiceStreams() {
    if (inetES) { try { inetES.close(); } catch (e) {} inetES = null; }
    if (lanES) { try { lanES.close(); } catch (e) {} lanES = null; }
    inetConnected = false;
    lanConnected = false;
  }

  function connectDiceStreams(forceReconnect = false) {
    const cfg = getRoomConfig();
    if (!cfg.enabled) {
      closeDiceStreams();
      currentTopic = "";
      updateDiceStatusUI();
      return;
    }

    const topic = "nevaris-rp-dice-test-" + cfg.room;
    const inetAlive = inetES && inetES.readyState !== 2;
    const lanAlive = lanES && lanES.readyState !== 2;
    if (!forceReconnect && currentTopic === topic && inetAlive && lanAlive) {
      return;
    }

    if (forceReconnect || currentTopic !== topic) {
      closeDiceStreams();
      currentTopic = topic;
    }

    // Pré-remplir seenRollIds avec l'historique déjà connu pour ne pas rejouer de vieux jets
    getRollHistory().forEach(r => { if (r && r.id) seenRollIds.add(r.id); });

    // Canal 1 : Internet temps réel (4G/5G + Wi-Fi distant, fonctionne même PC éteint)
    if (typeof EventSource !== "undefined") {
      if (!inetES || inetES.readyState === 2) {
        try {
          inetOpenedAt = Date.now();
          inetES = new EventSource(`https://ntfy.sh/${encodeURIComponent(topic)}/sse?since=10m`);
          inetES.onopen = () => {
            inetConnected = true;
            inetOpenedAt = Date.now();
            updateDiceStatusUI();
          };
          inetES.onmessage = ev => {
            try {
              const env = JSON.parse(ev.data);
              if (env && env.event === "message" && env.message) {
                const roll = JSON.parse(env.message);
                const age = Date.now() - (roll.ts || 0);
                const isLive = (Date.now() - inetOpenedAt > 1500) || (age >= -5000 && age < 6000);
                handleIncomingRoll(roll, isLive);
              }
            } catch (e) {}
          };
          inetES.onerror = () => {
            inetConnected = false;
            updateDiceStatusUI();
          };
        } catch (e) {}
      }

      // Canal 2 : Serveur Wi-Fi local PC (< 20 ms sur le même réseau, filtré par code de table)
      if (!lanES || lanES.readyState === 2) {
        try {
          lanOpenedAt = Date.now();
          lanES = new EventSource(`${API_BASE}/api/rolls/stream?room=${encodeURIComponent(cfg.room)}`);
          lanES.onopen = () => {
            lanConnected = true;
            lanOpenedAt = Date.now();
            updateDiceStatusUI();
          };
          lanES.onmessage = ev => {
            try {
              const roll = JSON.parse(ev.data);
              const age = Date.now() - (roll.ts || 0);
              const isLive = (Date.now() - lanOpenedAt > 1000) || (age >= -5000 && age < 6000);
              handleIncomingRoll(roll, isLive);
            } catch (e) {}
          };
          lanES.onerror = () => {
            lanConnected = false;
            updateDiceStatusUI();
          };
        } catch (e) {}
      }
    }

    // Canal 3 : Autres onglets du même navigateur (instantané 1 ms, filtré par code de table)
    if (!diceBC && typeof BroadcastChannel !== "undefined") {
      try {
        diceBC = new BroadcastChannel("nevaris_dice_rolls_bc");
        diceBC.onmessage = ev => {
          if (ev.data && ev.data.id) handleIncomingRoll(ev.data, true);
        };
      } catch (e) {}
    }

    updateDiceStatusUI();
  }

  function publishRoll(rawRoll) {
    const cfg = getRoomConfig();
    const safeCls = ALLOWED_ROLL_CLS.has(rawRoll.cls) ? rawRoll.cls : "";
    const roll = {
      id: rawRoll.id || ("r_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8)),
      senderId: MY_SENDER_ID,
      room: cfg.room,
      ts: rawRoll.ts || Date.now(),
      profile: rawRoll.profile || "Joueur",
      nom: rawRoll.nom || "Dé",
      final: rawRoll.final,
      max: Number(rawRoll.max) || 20,
      cls: safeCls,
      detail: rawRoll.detail || "",
      phrase: rawRoll.phrase || ""
    };

    seenRollIds.add(roll.id);
    storeRollInHistory(roll);

    if (!cfg.enabled) return roll;

    const json = JSON.stringify(roll);
    const topic = "nevaris-rp-dice-test-" + cfg.room;

    if (diceBC) {
      try { diceBC.postMessage(roll); } catch (e) {}
    }

    // Envoi double canal en parallèle (Wi-Fi local + Internet 4G/5G)
    fetch(`${API_BASE}/api/rolls`, {
      method: "POST",
      headers: { "Content-Type": "application/json;charset=UTF-8" },
      body: json
    }).catch(() => {});

    fetch(`https://ntfy.sh/${encodeURIComponent(topic)}`, {
      method: "POST",
      body: json
    }).catch(() => {});

    return roll;
  }

  function openRoomModal() {
    let modal = document.getElementById("nevarisRoomModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "nevarisRoomModal";
      modal.innerHTML = `
        <div class="nrm-box">
          <h3><span>🌐 Table de Dés en Direct</span></h3>
          <div id="nrmStatusText" class="nrm-status">⏳ Connexion...</div>
          <label style="font-size:0.84rem;color:var(--muted)">Code de la table partagée :</label>
          <div class="nrm-row">
            <input type="text" id="nrmRoomInput" maxlength="32" placeholder="Ex : nevaris-7429">
            <button type="button" id="nrmCopyBtn" title="Copier le code">📋</button>
            <button type="button" id="nrmRandBtn" title="Générer un nouveau code">🎲</button>
          </div>
          <label class="nrm-toggle">
            <input type="checkbox" id="nrmEnabledChk">
            <span>Partager & recevoir les jets en direct</span>
          </label>
          <div class="nrm-help">
            Tous les appareils ayant le <strong>même code de table</strong> voient chaque lancer de dé en direct (animation + résultat + historique), que ce soit sur le même Wi-Fi ou à distance en 4G/5G.
          </div>
          <div class="nrm-actions">
            <button type="button" id="nrmCancelBtn">Fermer</button>
            <button type="button" class="primary" id="nrmSaveBtn">✅ Valider</button>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
      modal.onclick = e => { if (e.target === modal) modal.classList.remove("open"); };
      modal.querySelector("#nrmCancelBtn").onclick = () => modal.classList.remove("open");
      modal.querySelector("#nrmRandBtn").onclick = () => {
        const code = "nevaris-" + Math.floor(1000 + Math.random() * 9000);
        modal.querySelector("#nrmRoomInput").value = code;
      };
      modal.querySelector("#nrmCopyBtn").onclick = () => {
        const val = sanitizeRoomCode(modal.querySelector("#nrmRoomInput").value);
        const btn = modal.querySelector("#nrmCopyBtn");
        copyTextSafe(val).then(ok => {
          btn.textContent = ok ? "✅" : "❌";
          setTimeout(() => { btn.textContent = "📋"; }, 1200);
        });
      };
      modal.querySelector("#nrmRoomInput").addEventListener("keydown", e => {
        if (e.key === "Enter") { e.preventDefault(); modal.querySelector("#nrmSaveBtn").click(); }
      });
      modal.querySelector("#nrmSaveBtn").onclick = () => {
        const code = modal.querySelector("#nrmRoomInput").value;
        const on = modal.querySelector("#nrmEnabledChk").checked;
        saveRoomConfig(code, on);
        modal.classList.remove("open");
      };
    }

    const cfg = getRoomConfig();
    modal.querySelector("#nrmRoomInput").value = cfg.room;
    modal.querySelector("#nrmEnabledChk").checked = cfg.enabled;
    updateDiceStatusUI();
    modal.classList.add("open");
  }

  window.NevarisDiceSync = {
    getRoom: getRoomConfig,
    setRoom: saveRoomConfig,
    getStatus: getDiceConnectionInfo,
    getHistory: getRollHistory,
    publishRoll,
    openRoomModal,
    subscribe: fn => {
      diceListeners.add(fn);
      return () => diceListeners.delete(fn);
    },
    onStatusChange: fn => {
      statusListeners.add(fn);
      try { fn(getDiceConnectionInfo()); } catch (e) {}
      return () => statusListeners.delete(fn);
    }
  };

  window.addEventListener("storage", e => {
    if (e.key === ROOM_KEY) {
      connectDiceStreams(true);
      updateDiceStatusUI();
    } else if (e.key === ROLLS_KEY && e.newValue) {
      try {
        const arr = JSON.parse(e.newValue);
        if (Array.isArray(arr) && arr.length) {
          const newest = arr[0];
          const age = Date.now() - (newest.ts || 0);
          handleIncomingRoll(newest, age >= -5000 && age < 6000);
        }
      } catch (err) {}
    }
  });

  // 8. Détection automatique des mises à jour OTA (sans retélécharger l'APK)
  let knownBundleHash = (IS_NATIVE && typeof window.NevarisNative.getBundleHash === "function")
    ? (window.NevarisNative.getBundleHash() || "")
    : "";

  function showOtaBanner(text, applyLabel) {
    let el = document.getElementById("nevarisOtaBanner");
    if (!el) {
      el = document.createElement("div");
      el.id = "nevarisOtaBanner";
      el.innerHTML = `
        <span id="otaMsg"></span>
        <div style="display:flex;align-items:center;gap:4px;flex-shrink:0">
          <button type="button" class="ota-apply" id="otaApplyBtn">Appliquer</button>
          <button type="button" class="ota-close" id="otaCloseBtn" title="Plus tard">✕</button>
        </div>
      `;
      document.body.appendChild(el);
      el.querySelector("#otaCloseBtn").onclick = () => el.classList.remove("show");
      el.querySelector("#otaApplyBtn").onclick = () => {
        el.classList.remove("show");
        if (IS_NATIVE && typeof window.NevarisNative.reloadApp === "function") {
          window.NevarisNative.reloadApp();
        } else {
          location.reload();
        }
      };
    }
    el.querySelector("#otaMsg").textContent = text;
    el.querySelector("#otaApplyBtn").textContent = applyLabel || "Appliquer";
    el.classList.add("show");
  }

  window.__nevarisOnOtaReady = (count, hash) => {
    if (hash) knownBundleHash = hash;
    const plural = count > 1 ? "s" : "";
    showOtaBanner(`✨ Mise à jour téléchargée (${count} fichier${plural})`, "Appliquer");
  };

  async function pollAppManifest() {
    if (PAGE === "mobile") return;
    try {
      const res = await fetch(`${API_BASE}/api/app-manifest?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (!data || !data.bundleHash) return;
      if (!knownBundleHash) {
        knownBundleHash = data.bundleHash;
        return;
      }
      if (data.bundleHash !== knownBundleHash) {
        knownBundleHash = data.bundleHash;
        if (IS_NATIVE && typeof window.NevarisNative.checkForUpdates === "function") {
          window.NevarisNative.checkForUpdates(false);
        } else {
          showOtaBanner("✨ Nouvelle mise à jour disponible", "Recharger");
        }
      }
    } catch (e) {}
  }


  // 9. Outils RP Globaux : Horloge & 2 Lunes (Séléné/Nyx), Ambiances WebAudio, Bloc-Notes & 6 Thèmes
  const THEMES = [
    { id: "violet", name: "🌙 Violet Auralis", bg: "#1b1426", fg: "#f1e9ff", dot: "#8a5cf5" },
    { id: "ocean", name: "🌊 Océan Émeraude", bg: "#0b1f24", fg: "#e8fbff", dot: "#14b8a6" },
    { id: "parchment", name: "📜 Parchemin", bg: "#efe4cc", fg: "#2a1d11", dot: "#8b5a2b" },
    { id: "sylvarene", name: "🌿 Sylvarène", bg: "#0f1f16", fg: "#ecfdf5", dot: "#34d399" },
    { id: "drakmor", name: "🔥 Drakmor", bg: "#1c110f", fg: "#fff3eb", dot: "#f97316" },
    { id: "aethelgard", name: "👑 Aethelgard", bg: "#0d1629", fg: "#f0f5ff", dot: "#eab308" }
  ];

  function applyTheme(id) {
    const valid = THEMES.some(t => t.id === id) ? id : "violet";
    document.documentElement.setAttribute("data-theme", valid);
    localStorage.setItem(THEME_KEY, valid);
    document.querySelectorAll(".theme-swatch").forEach(b => {
      b.classList.toggle("active", b.dataset.theme === valid);
    });
  }
  applyTheme(localStorage.getItem(THEME_KEY) || "violet");

  // --- Horloge RP & 2 Lunes (Séléné cycle 28j, Nyx cycle 19j) ---
  const WEATHERS = [
    { id: "clair", label: "☀️ Clair" },
    { id: "nuage", label: "⛅ Nuageux" },
    { id: "pluie", label: "🌧️ Pluie" },
    { id: "orage", label: "⛈️ Orage" },
    { id: "brume", label: "🌫️ Brume" },
    { id: "neige", label: "❄️ Neige" }
  ];

  function getWorldState() {
    try {
      const w = JSON.parse(localStorage.getItem(WORLD_KEY) || "null");
      if (w && typeof w === "object") {
        const yr = Number(w.year), dy = Number(w.day), hr = Number(w.hour), so = Number(w.seleneOffset), no = Number(w.nyxOffset);
        return {
          year: Number.isFinite(yr) ? yr : 1079,
          day: Number.isFinite(dy) ? Math.max(1, dy) : 1,
          hour: Number.isFinite(hr) ? ((hr % 24) + 24) % 24 : 20,
          weather: w.weather || "clair",
          seleneOffset: Number.isFinite(so) ? so : 10,
          nyxOffset: Number.isFinite(no) ? no : 4
        };
      }
    } catch (e) {}
    return { year: 1079, day: 1, hour: 20, weather: "clair", seleneOffset: 10, nyxOffset: 4 };
  }

  function saveWorldState(w) {
    localStorage.setItem(WORLD_KEY, JSON.stringify(w));
    renderRpClockViews();
    try { window.dispatchEvent(new CustomEvent("nevaris:local-update", { detail: { key: WORLD_KEY } })); } catch (e) {}
  }

  function getMomentLabel(h) {
    if (h >= 5 && h < 8) return "🌅 Aube";
    if (h >= 8 && h < 12) return "☀️ Matin";
    if (h >= 12 && h < 14) return "🔆 Midi";
    if (h >= 14 && h < 18) return "🌤️ Après-midi";
    if (h >= 18 && h < 21) return "🌇 Crépuscule";
    return "🌙 Nuit";
  }

  function getMoonPhase(day, cycle, offset) {
    const pos = ((day - 1 + offset) % cycle + cycle) % cycle;
    const ratio = pos / cycle; // 0 = Nouvelle, 0.5 = Pleine
    const illum = Math.round((1 - Math.cos(ratio * Math.PI * 2)) * 50);
    let name = "Pleine Lune";
    if (ratio < 0.06 || ratio >= 0.94) name = "Nouvelle Lune";
    else if (ratio < 0.22) name = "Premier Croissant";
    else if (ratio < 0.29) name = "Premier Quartier";
    else if (ratio < 0.44) name = "Gibbeuse Croissante";
    else if (ratio < 0.56) name = "Pleine Lune";
    else if (ratio < 0.72) name = "Gibbeuse Décroissante";
    else if (ratio < 0.79) name = "Dernier Quartier";
    else name = "Dernier Croissant";
    return { pos, ratio, illum, name };
  }

  function makeMoonSvg(ratio, lightColor, darkColor) {
    // Disque lunaire SVG propre reflétant la phase (ratio 0..1)
    const cx = 21, cy = 21, r = 18;
    const waxing = ratio <= 0.5;
    const phase = waxing ? ratio * 2 : (1 - ratio) * 2; // 0 (new) -> 1 (full)
    const rx = Math.abs(Math.cos(phase * Math.PI)) * r;
    const sweep1 = waxing ? 1 : 0;
    const sweep2 = phase < 0.5 ? (waxing ? 0 : 1) : (waxing ? 1 : 0);
    if (phase < 0.03) {
      return `<svg class="moon-orb" viewBox="0 0 42 42"><circle cx="21" cy="21" r="18" fill="${darkColor}" stroke="${lightColor}" stroke-opacity="0.45" stroke-width="1.5"/></svg>`;
    }
    if (phase > 0.97) {
      return `<svg class="moon-orb" viewBox="0 0 42 42"><circle cx="21" cy="21" r="18" fill="${lightColor}"/></svg>`;
    }
    const d = `M ${cx} ${cy - r} A ${r} ${r} 0 0 ${sweep1} ${cx} ${cy + r} A ${rx.toFixed(1)} ${r} 0 0 ${sweep2} ${cx} ${cy - r} Z`;
    return `<svg class="moon-orb" viewBox="0 0 42 42"><circle cx="21" cy="21" r="18" fill="${darkColor}" stroke="${lightColor}" stroke-opacity="0.4" stroke-width="1.2"/><path d="${d}" fill="${lightColor}"/></svg>`;
  }

  // --- Ambiances Sonores & Bruitages RP (100 % synthétisés en Web Audio API hors-ligne) ---
  let ambCtx = null;
  let ambMaster = null;
  let ambActiveId = null;
  let ambNodes = [];
  let ambInterval = null;
  let ambVol = Math.max(0.05, Math.min(0.85, Number(rawGet(AMB_VOL_KEY)) || 0.35));
  let cachedPinkNoise = null;
  let cachedWhiteNoise = null;

  function getAudioCtx() {
    ambCtx = ambCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (ambCtx.state === "suspended") ambCtx.resume();
    return ambCtx;
  }

  function makeNoiseBuffer(ctx, pink) {
    if (pink && cachedPinkNoise && cachedPinkNoise.sampleRate === ctx.sampleRate) return cachedPinkNoise;
    if (!pink && cachedWhiteNoise && cachedWhiteNoise.sampleRate === ctx.sampleRate) return cachedWhiteNoise;
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (pink) {
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        d[i] = (b0 + b1 + b2 + w * 0.02) * 1.8;
      } else {
        d[i] = w;
      }
    }
    if (pink) cachedPinkNoise = buf; else cachedWhiteNoise = buf;
    return buf;
  }

  function stopAmbiance() {
    clearInterval(ambInterval);
    ambInterval = null;
    ambNodes.forEach(n => { try { n.stop && n.stop(); n.disconnect && n.disconnect(); } catch (e) {} });
    ambNodes = [];
    ambActiveId = null;
    updateAmbButtons();
  }

  function startAmbiance(id) {
    if (ambActiveId === id) {
      stopAmbiance();
      return;
    }
    stopAmbiance();
    try {
      const ctx = getAudioCtx();
      ambMaster = ctx.createGain();
      ambMaster.gain.value = ambVol;
      ambMaster.connect(ctx.destination);
      ambNodes.push(ambMaster);

      if (id === "rain") {
        const src = ctx.createBufferSource();
        src.buffer = makeNoiseBuffer(ctx, true);
        src.loop = true;
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 1100;
        bp.Q.value = 0.6;
        src.connect(bp); bp.connect(ambMaster); src.start();
        ambNodes.push(src, bp);
      } else if (id === "tavern") {
        // Feu de cheminée chaleureux + crépitements doux
        const src = ctx.createBufferSource();
        src.buffer = makeNoiseBuffer(ctx, true);
        src.loop = true;
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass"; lp.frequency.value = 280;
        const g = ctx.createGain(); g.gain.value = 1.25;
        src.connect(lp); lp.connect(g); g.connect(ambMaster); src.start();
        ambNodes.push(src, lp, g);
        ambInterval = setInterval(() => {
          if (!ambCtx || !ambMaster) return;
          if (Math.random() < 0.65) {
            const o = ctx.createOscillator();
            const cg = ctx.createGain();
            o.type = "triangle";
            o.frequency.value = 1400 + Math.random() * 2400;
            const t = ctx.currentTime;
            cg.gain.setValueAtTime(0.08 * Math.random(), t);
            cg.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
            o.connect(cg); cg.connect(ambMaster);
            o.start(t); o.stop(t + 0.05);
          }
        }, 160);
      } else if (id === "wind") {
        const src = ctx.createBufferSource();
        src.buffer = makeNoiseBuffer(ctx, true);
        src.loop = true;
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass"; bp.frequency.value = 420; bp.Q.value = 2.4;
        const lfo = ctx.createOscillator();
        const lfoG = ctx.createGain();
        lfo.frequency.value = 0.16;
        lfoG.gain.value = 210;
        lfo.connect(lfoG); lfoG.connect(bp.frequency);
        src.connect(bp); bp.connect(ambMaster);
        src.start(); lfo.start();
        ambNodes.push(src, bp, lfo, lfoG);
      } else if (id === "forge") {
        const src = ctx.createBufferSource();
        src.buffer = makeNoiseBuffer(ctx, true);
        src.loop = true;
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass"; lp.frequency.value = 220;
        src.connect(lp); lp.connect(ambMaster); src.start();
        ambNodes.push(src, lp);
        ambInterval = setInterval(() => {
          if (!ambCtx || !ambMaster) return;
          const t = ctx.currentTime;
          [880, 1320, 1760].forEach((f, idx) => {
            const o = ctx.createOscillator();
            const g = ctx.createGain();
            o.type = "sine"; o.frequency.value = f + Math.random() * 15;
            g.gain.setValueAtTime(0.11 / (idx + 1), t);
            g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
            o.connect(g); g.connect(ambMaster);
            o.start(t); o.stop(t + 0.48);
          });
        }, 1700);
      }
      ambActiveId = id;
    } catch (e) {}
    updateAmbButtons();
  }

  function updateAmbButtons() {
    document.querySelectorAll(".amb-btn[data-amb]").forEach(b => {
      b.classList.toggle("playing", b.dataset.amb === ambActiveId);
    });
  }

  function playSfx(kind) {
    try {
      const ctx = getAudioCtx();
      const t = ctx.currentTime;
      if (kind === "coin") {
        [1568, 2093, 2637].forEach((f, i) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = "sine"; o.frequency.value = f;
          g.gain.setValueAtTime(0.12, t + i * 0.055);
          g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.055 + 0.24);
          o.connect(g); g.connect(ctx.destination);
          o.start(t + i * 0.055); o.stop(t + i * 0.055 + 0.26);
        });
      } else if (kind === "blade") {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "sawtooth";
        o.frequency.setValueAtTime(1400, t);
        o.frequency.exponentialRampToValueAtTime(3400, t + 0.16);
        const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 1200;
        g.gain.setValueAtTime(0.11, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        o.connect(hp); hp.connect(g); g.connect(ctx.destination);
        o.start(t); o.stop(t + 0.3);
      } else if (kind === "door") {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "sawtooth";
        o.frequency.setValueAtTime(160, t);
        o.frequency.linearRampToValueAtTime(240, t + 0.22);
        o.frequency.linearRampToValueAtTime(125, t + 0.55);
        g.gain.setValueAtTime(0.1, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.58);
        o.connect(g); g.connect(ctx.destination);
        o.start(t); o.stop(t + 0.6);
      } else if (kind === "thunder") {
        const src = ctx.createBufferSource();
        src.buffer = makeNoiseBuffer(ctx, true);
        const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 180;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.55, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 1.5);
        src.connect(lp); lp.connect(g); g.connect(ctx.destination);
        src.start(t); src.stop(t + 1.55);
      }
    } catch (e) {}
  }

  window.NevarisAudio = {
    playCoin: () => {
      if (localStorage.getItem(COIN_SFX_KEY) !== "0") playSfx("coin");
      try { spawnFloatSparks(window.innerWidth * 0.5, window.innerHeight * 0.35, ["🪙", "✨"], 5); } catch (e) {}
    },
    playSfx,
    startAmbiance,
    stopAmbiance
  };

  function renderRpClockViews() {
    const w = getWorldState();
    const sel = getMoonPhase(w.day, 28, w.seleneOffset);
    const nyx = getMoonPhase(w.day, 19, w.nyxOffset);
    const weatherObj = WEATHERS.find(x => x.id === w.weather) || WEATHERS[0];
    const moment = getMomentLabel(w.hour);
    const hh = String(w.hour).padStart(2, "0") + "h00";

    const mini = document.getElementById("rpClockMini");
    if (mini) {
      mini.textContent = `${moment.split(" ")[0]} J${w.day} • ${hh} ${weatherObj.label.split(" ")[0]}`;
    }
    const mobMini = document.getElementById("rpClockMobMini");
    if (mobMini) {
      const isDoubleFull = sel.illum >= 92 && nyx.illum >= 92;
      const isMoonless = sel.illum <= 8 && nyx.illum <= 8;
      mobMini.textContent = `${moment.split(" ")[0]} ${String(w.hour).padStart(2, "0")}h`;
      mobMini.style.borderColor = isDoubleFull ? "#ffd700" : isMoonless ? "#ff6b6b" : "";
    }

    const sum = document.getElementById("rpWorldSummary");
    if (sum) {
      sum.innerHTML = `<strong>An ${w.year} — Jour ${w.day}</strong> • ${hh} (${moment}) • ${weatherObj.label}`;
    }
    const moonsEl = document.getElementById("rpMoonsGrid");
    if (moonsEl) {
      let special = "";
      if (sel.illum >= 92 && nyx.illum >= 92) special = `<div style="grid-column:1/-1;text-align:center;font-size:0.8rem;color:#ffd700;padding:4px 8px;background:rgba(255,215,0,0.12);border:1px solid #ffd700;border-radius:8px">✨ Double Pleine Lune (Séléné & Nyx) !</div>`;
      else if (sel.illum <= 8 && nyx.illum <= 8) special = `<div style="grid-column:1/-1;text-align:center;font-size:0.8rem;color:#ff8b94;padding:4px 8px;background:rgba(255,107,107,0.12);border:1px solid #7a2d36;border-radius:8px">🌑 Nuit Sans Lunes — Obscurité totale</div>`;
      moonsEl.innerHTML = `
        <div class="moon-card">
          ${makeMoonSvg(sel.ratio, "#e2e8f0", "#1e293b")}
          <div>
            <div style="font-weight:bold;font-size:0.9rem">🌕 Séléné</div>
            <div style="font-size:0.78rem;color:var(--muted)">${sel.name}</div>
            <div style="font-size:0.72rem;color:var(--accent)">Clarté ${sel.illum}%</div>
          </div>
        </div>
        <div class="moon-card">
          ${makeMoonSvg(nyx.ratio, "#a78bfa", "#1e1b4b")}
          <div>
            <div style="font-weight:bold;font-size:0.9rem">🟣 Nyx</div>
            <div style="font-size:0.78rem;color:var(--muted)">${nyx.name}</div>
            <div style="font-size:0.72rem;color:var(--accent)">Clarté ${nyx.illum}%</div>
          </div>
        </div>
        ${special}
      `;
    }
    document.querySelectorAll("#rpWeatherRow button").forEach(b => {
      b.classList.toggle("active", b.dataset.w === w.weather);
    });
  }

  function openRpDrawer(initialTab = "world") {
    let modal = document.getElementById("nevarisRpModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "nevarisRpModal";
      modal.innerHTML = `
        <div id="rpDrawerBox">
          <div class="rp-head">
            <h3>🌙 Outils RP — Névaris</h3>
            <button type="button" class="nrt-close" id="rpCloseBtn" title="Fermer">✕</button>
          </div>
          <div class="rp-tabs">
            <button type="button" data-rptab="world">🌙 Lunes</button>
            <button type="button" data-rptab="audio">🎵 Sons</button>
            <button type="button" data-rptab="notes">📝 Notes</button>
            <button type="button" data-rptab="theme">🎨 Thème</button>
          </div>

          <div class="rp-pane" id="rp-pane-world">
            <div id="rpWorldSummary" style="text-align:center;font-size:0.92rem;padding:8px;border-radius:9px;background:var(--bg);border:1px solid var(--border-soft)"></div>
            <div class="moons-grid" id="rpMoonsGrid"></div>
            <div class="rp-chip-row" style="justify-content:center">
              <button type="button" id="rpHPlus1">+1 h</button>
              <button type="button" id="rpHPlus4">+4 h</button>
              <button type="button" id="rpSetDawn">🌅 Aube</button>
              <button type="button" id="rpSetNoon">☀️ Midi</button>
              <button type="button" id="rpSetNight">🌙 Nuit</button>
              <button type="button" id="rpDayMinus">−1 j</button>
              <button type="button" id="rpDayPlus">📅 Jour +1</button>
            </div>
            <div style="font-size:0.78rem;color:var(--muted)">Météo actuelle :</div>
            <div class="rp-chip-row" id="rpWeatherRow">
              ${WEATHERS.map(w => `<button type="button" data-w="${w.id}">${w.label}</button>`).join("")}
            </div>
          </div>

          <div class="rp-pane" id="rp-pane-audio">
            <div style="font-size:0.8rem;color:var(--muted)">Ambiances en boucle (100 % hors-ligne) :</div>
            <div class="amb-grid">
              <button type="button" class="amb-btn" data-amb="tavern">🔥 Taverne & Foyer</button>
              <button type="button" class="amb-btn" data-amb="rain">🌧️ Pluie Nocturne</button>
              <button type="button" class="amb-btn" data-amb="wind">🌲 Vent Sylvarène</button>
              <button type="button" class="amb-btn" data-amb="forge">⚒️ Forge Drakmor</button>
            </div>
            <div style="display:flex;align-items:center;gap:10px">
              <span style="font-size:0.8rem;color:var(--muted)">Volume :</span>
              <input type="range" id="rpVolSlider" min="0.05" max="0.85" step="0.05" value="0.35" style="flex:1;min-height:auto">
              <button type="button" class="small" id="rpStopAmb">⏹️ Stop</button>
            </div>
            <div style="font-size:0.8rem;color:var(--muted);margin-top:4px">Bruitages rapides :</div>
            <div class="rp-chip-row">
              <button type="button" data-sfx="coin">🪙 Pièces</button>
              <button type="button" data-sfx="blade">⚔️ Lame</button>
              <button type="button" data-sfx="door">🚪 Porte</button>
              <button type="button" data-sfx="thunder">⚡ Tonnerre</button>
            </div>
            <label class="nrm-toggle" style="margin-top:2px">
              <input type="checkbox" id="rpCoinSfxChk">
              <span>Tintement de pièces lors d'un achat / gain</span>
            </label>
          </div>

          <div class="rp-pane" id="rp-pane-notes">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap">
              <span style="font-size:0.8rem;color:var(--muted)">Bloc-notes synchronisé PC ↔ Mobile</span>
              <div style="display:flex;gap:5px">
                <button type="button" class="small" id="rpNoteStamp">🕒 Horodater</button>
                <button type="button" class="small" id="rpNoteCopy">📋 Copier</button>
              </div>
            </div>
            <textarea id="rpNotesArea" rows="8" placeholder="Indices, noms, dettes rapides, secrets de la session..." style="width:100%;box-sizing:border-box;resize:vertical;padding:9px;border-radius:9px"></textarea>
          </div>

          <div class="rp-pane" id="rp-pane-theme">
            <div style="font-size:0.8rem;color:var(--muted)">Choisis l'ambiance visuelle de cet appareil :</div>
            <div class="theme-grid">
              ${THEMES.map(t => `
                <button type="button" class="theme-swatch" data-theme="${t.id}" style="background:${t.bg};color:${t.fg}">
                  <span class="theme-dot" style="background:${t.dot}"></span>
                  <span>${t.name}</span>
                </button>
              `).join("")}
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
      modal.onclick = e => { if (e.target === modal) modal.classList.remove("open"); };
      modal.querySelector("#rpCloseBtn").onclick = () => modal.classList.remove("open");

      const switchRpTab = name => {
        modal.querySelectorAll(".rp-tabs button").forEach(b => b.classList.toggle("active", b.dataset.rptab === name));
        modal.querySelectorAll(".rp-pane").forEach(p => p.classList.toggle("active", p.id === "rp-pane-" + name));
      };
      modal.querySelectorAll(".rp-tabs button").forEach(b => {
        b.onclick = () => switchRpTab(b.dataset.rptab);
      });
      modal._switchTab = switchRpTab;

      // Contrôles Horloge
      const shiftTime = (dh, dd) => {
        const w = getWorldState();
        let totalH = w.hour + dh;
        let addD = dd + Math.floor(totalH / 24);
        w.hour = ((totalH % 24) + 24) % 24;
        w.day = Math.max(1, w.day + addD);
        saveWorldState(w);
      };
      modal.querySelector("#rpHPlus1").onclick = () => shiftTime(1, 0);
      modal.querySelector("#rpHPlus4").onclick = () => shiftTime(4, 0);
      modal.querySelector("#rpSetDawn").onclick = () => { const w = getWorldState(); w.hour = 6; saveWorldState(w); };
      modal.querySelector("#rpSetNoon").onclick = () => { const w = getWorldState(); w.hour = 12; saveWorldState(w); };
      modal.querySelector("#rpSetNight").onclick = () => { const w = getWorldState(); w.hour = 22; saveWorldState(w); };
      modal.querySelector("#rpDayMinus").onclick = () => shiftTime(0, -1);
      modal.querySelector("#rpDayPlus").onclick = () => shiftTime(0, 1);
      modal.querySelectorAll("#rpWeatherRow button").forEach(b => {
        b.onclick = () => { const w = getWorldState(); w.weather = b.dataset.w; saveWorldState(w); };
      });

      // Contrôles Audio
      modal.querySelectorAll(".amb-btn[data-amb]").forEach(b => {
        b.onclick = () => startAmbiance(b.dataset.amb);
      });
      modal.querySelector("#rpStopAmb").onclick = stopAmbiance;
      modal.querySelector("#rpVolSlider").value = String(ambVol);
      modal.querySelector("#rpVolSlider").oninput = e => {
        ambVol = Math.max(0.05, Math.min(0.85, Number(e.target.value) || 0.35));
        rawSet(AMB_VOL_KEY, String(ambVol));
        if (ambMaster) ambMaster.gain.value = ambVol;
      };
      modal.querySelectorAll("[data-sfx]").forEach(b => {
        b.onclick = () => playSfx(b.dataset.sfx);
      });
      const coinChk = modal.querySelector("#rpCoinSfxChk");
      coinChk.checked = localStorage.getItem(COIN_SFX_KEY) !== "0";
      coinChk.onchange = () => localStorage.setItem(COIN_SFX_KEY, coinChk.checked ? "1" : "0");

      // Bloc-Notes synchronisé
      const notesEl = modal.querySelector("#rpNotesArea");
      let noteTimer = null;
      const flushRpNotes = () => {
        clearTimeout(noteTimer);
        localStorage.setItem(NOTES_KEY, notesEl.value);
        try { window.dispatchEvent(new CustomEvent("nevaris:local-update", { detail: { key: NOTES_KEY } })); } catch (e) {}
      };
      notesEl.oninput = () => {
        clearTimeout(noteTimer);
        noteTimer = setTimeout(flushRpNotes, 300);
      };
      notesEl.onblur = flushRpNotes;
      modal.querySelector("#rpNoteStamp").onclick = () => {
        const w = getWorldState();
        const stamp = `[An ${w.year} • J${w.day} • ${String(w.hour).padStart(2, "0")}h] `;
        notesEl.value = (notesEl.value ? notesEl.value.trimEnd() + "\n" : "") + stamp;
        flushRpNotes();
        notesEl.focus();
      };
      modal.querySelector("#rpNoteCopy").onclick = () => {
        const b = modal.querySelector("#rpNoteCopy");
        copyTextSafe(notesEl.value).then(ok => {
          b.textContent = ok ? "✅ Copié" : "❌ Erreur";
          setTimeout(() => { b.textContent = "📋 Copier"; }, 1200);
        });
      };

      // Thèmes
      modal.querySelectorAll(".theme-swatch").forEach(b => {
        b.onclick = () => applyTheme(b.dataset.theme);
      });
    }

    const notesEl = modal.querySelector("#rpNotesArea");
    if (notesEl && document.activeElement !== notesEl) {
      notesEl.value = localStorage.getItem(NOTES_KEY) || "";
    }
    applyTheme(localStorage.getItem(THEME_KEY) || "violet");
    renderRpClockViews();
    updateAmbButtons();
    modal._switchTab(initialTab);
    modal.classList.add("open");
  }

  function positionInstanceRibbon() {
    const bar = document.getElementById("nevarisInstBar");
    if (!bar) return;
    const mob = isMobileViewport();
    const drawer = document.querySelector(".m-tools-drawer");
    const mTop = document.querySelector(".m-topbar");
    const nav = document.querySelector("nav.topnav");
    if (mob) {
      const anchor = (drawer && drawer.parentNode) ? drawer : mTop;
      if (anchor && anchor.parentNode && anchor.nextElementSibling !== bar) {
        anchor.insertAdjacentElement("afterend", bar);
      }
    } else if (nav && nav.parentNode && nav.nextElementSibling !== bar) {
      nav.insertAdjacentElement("afterend", bar);
    }
  }

  function createInstanceRibbon() {
    if (!INST || PAGE === "index" || PAGE === "mobile") return;
    let bar = document.getElementById("nevarisInstBar");
    if (!bar) {
      bar = document.createElement("a");
      bar.id = "nevarisInstBar";
      bar.href = "index.html?choose=1";
      bar.title = "Changer d'instance de roleplay";
      document.body.prepend(bar);
    }
    positionInstanceRibbon();
    const act = INST.getActive();
    bar.innerHTML = "";
    const dot = document.createElement("span");
    dot.className = "nib-dot";
    dot.style.background = act.color || "#8a5cf5";
    const txt = document.createElement("span");
    txt.className = "nib-txt";
    txt.textContent = (act.icon || "🌙") + " ";
    const strong = document.createElement("strong");
    strong.textContent = act.name || "Nevaris - Vierbreena";
    txt.append(strong);
    const sw = document.createElement("span");
    sw.className = "nib-sw";
    sw.textContent = "⇄ Changer";
    bar.append(dot, txt, sw);
  }

  function refreshInstanceUI() {
    createInstanceRibbon();
    renderRpClockViews();
    connectDiceStreams(true);
  }

  // 9b. Palette de Commandes Rapides (Ctrl+K / Bouton 🔍)
  function buildCommandItems() {
    const items = [
      { group: "Pages", ico: "🏠", label: "Accueil & Tableau de bord", keys: "home accueil dashboard", run: () => { location.href = "index.html"; } },
      { group: "Pages", ico: "🎲", label: "Jets de Dé (d20)", keys: "des dice lancer jet", run: () => { location.href = "lancer_de_d%C3%A9.html"; } },
      { group: "Pages", ico: "📖", label: "Fiches Personnages", keys: "persos fiches attributs", run: () => { location.href = "personnages.html"; } },
      { group: "Pages", ico: "💰", label: "Comptes, Bourse & Biens", keys: "comptes argent cronus boutique inventaire", run: () => { location.href = "comptes.html"; } },
      { group: "Pages", ico: "🗺️", label: "Carte du Monde Névaris", keys: "carte map atlas voyage", run: () => { location.href = "carte.html"; } },
      { group: "Pages", ico: "✨", label: "Univers (Magie, Codex, PNJ, Chronique)", keys: "univers magie codex pnj quetes chronique", run: () => { location.href = "univers.html"; } },
      { group: "Pages", ico: "📜", label: "Générateur de Noms", keys: "noms pnj generer", run: () => { location.href = "generateur_noms.html"; } },
      { group: "Actions rapides", ico: "🎲", label: "Lancer un d20 libre (0–20) sur la table", keys: "roll de rapide hasard", run: () => {
        const val = Math.floor(Math.random() * 21);
        const cls = val === 0 ? "crit" : val === 20 ? "fail" : "";
        const r = publishRoll({ profile: "Table", nom: "d20 libre", final: val, max: 20, cls, detail: val === 0 ? "Réussite critique !" : val === 20 ? "Raté critique !" : "Jet libre rapide", phrase: `d20 libre : ${val}` });
        showFloatingRollToast(r);
      } },
      { group: "Actions rapides", ico: "🌙", label: "Horloge RP & 2 Lunes (Séléné / Nyx)", keys: "lunes heure meteo temps", run: () => openRpDrawer("world") },
      { group: "Actions rapides", ico: "📝", label: "Ouvrir le Bloc-Notes de session", keys: "notes bloc-notes ecrire", run: () => openRpDrawer("notes") },
      { group: "Actions rapides", ico: "🌐", label: "Configurer la Table de dés partagée", keys: "table sync room reseau", run: () => openRoomModal() },
      { group: "Ambiances", ico: "🔥", label: "Ambiance : Taverne & Foyer", keys: "son audio feu taverne", run: () => startAmbiance("tavern") },
      { group: "Ambiances", ico: "🌧️", label: "Ambiance : Pluie Nocturne", keys: "son audio pluie", run: () => startAmbiance("rain") },
      { group: "Ambiances", ico: "🌲", label: "Ambiance : Vent Sylvarène", keys: "son audio vent foret", run: () => startAmbiance("wind") },
      { group: "Ambiances", ico: "⚒️", label: "Ambiance : Forge Drakmor", keys: "son audio forge", run: () => startAmbiance("forge") },
      { group: "Ambiances", ico: "⏹️", label: "Couper l'ambiance sonore", keys: "stop mute couper son", run: () => stopAmbiance() }
    ];
    if (INST) {
      INST.getAll().forEach(inst => {
        const isCur = inst.id === INST.getActiveId();
        items.push({
          group: "Parties RP",
          ico: inst.icon || "🌙",
          label: `Basculer vers : ${inst.name}${isCur ? " (active)" : ""}`,
          keys: `instance partie campagne ${inst.name}`,
          run: () => {
            INST.setActive(inst.id);
            INST.markSessionLaunched();
            location.reload();
          }
        });
      });
    }
    THEMES.forEach(t => {
      items.push({
        group: "Thèmes",
        ico: "🎨",
        label: `Thème : ${t.name}`,
        keys: `theme couleur ${t.id} ${t.name}`,
        run: () => applyTheme(t.id)
      });
    });
    return items;
  }

  function openCommandPalette() {
    let modal = document.getElementById("nevarisCmdModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "nevarisCmdModal";
      modal.innerHTML = `
        <div class="ncm-box">
          <div class="ncm-head">
            <span>🔍</span>
            <input type="text" id="ncmInput" placeholder="Aller à une page, lancer un dé, changer de thème ou de partie..." autocomplete="off">
            <button type="button" class="nrt-close" id="ncmClose" title="Fermer (Échap)">✕</button>
          </div>
          <div class="ncm-list" id="ncmList"></div>
          <div class="ncm-foot">↑↓ Naviguer • Entrée Valider • Échap Fermer • Ctrl+K</div>
        </div>
      `;
      document.body.appendChild(modal);
      modal.onclick = e => { if (e.target === modal) modal.classList.remove("open"); };
      modal.querySelector("#ncmClose").onclick = () => modal.classList.remove("open");
    }
    const inp = modal.querySelector("#ncmInput");
    const listEl = modal.querySelector("#ncmList");
    const allItems = buildCommandItems();
    let filtered = allItems;
    let selIdx = 0;

    const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const renderList = () => {
      const q = norm(inp.value.trim());
      filtered = q ? allItems.filter(it => norm(`${it.group} ${it.label} ${it.keys}`).includes(q)) : allItems;
      if (selIdx >= filtered.length) selIdx = 0;
      listEl.innerHTML = "";
      if (!filtered.length) {
        const empty = document.createElement("div");
        empty.className = "ncm-empty";
        empty.textContent = "Aucun raccourci correspondant.";
        listEl.appendChild(empty);
        return;
      }
      filtered.slice(0, 14).forEach((it, idx) => {
        const row = document.createElement("button");
        row.type = "button";
        row.className = "ncm-item" + (idx === selIdx ? " active" : "");
        const left = document.createElement("span");
        left.textContent = `${it.ico} ${it.label}`;
        const grp = document.createElement("span");
        grp.className = "ncm-grp";
        grp.textContent = it.group;
        row.append(left, grp);
        row.onclick = () => { modal.classList.remove("open"); it.run(); };
        listEl.appendChild(row);
      });
    };

    inp.value = "";
    selIdx = 0;
    inp.oninput = () => { selIdx = 0; renderList(); };
    inp.onkeydown = e => {
      const maxShown = Math.min(filtered.length, 14);
      if (e.key === "ArrowDown" && maxShown) { e.preventDefault(); selIdx = (selIdx + 1) % maxShown; renderList(); }
      else if (e.key === "ArrowUp" && maxShown) { e.preventDefault(); selIdx = (selIdx - 1 + maxShown) % maxShown; renderList(); }
      else if (e.key === "Enter" && filtered[selIdx]) { e.preventDefault(); modal.classList.remove("open"); filtered[selIdx].run(); }
      else if (e.key === "Escape") { e.preventDefault(); modal.classList.remove("open"); }
    };
    renderList();
    modal.classList.add("open");
    setTimeout(() => inp.focus(), 20);
  }

  document.addEventListener("keydown", e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      openCommandPalette();
      return;
    }
    if (e.key === "Escape") {
      ["nevarisCmdModal", "nevarisRpModal", "nevarisRoomModal"].forEach(id => {
        const m = document.getElementById(id);
        if (m && m.classList.contains("open")) m.classList.remove("open");
      });
    }
  });

  // 10. Moteur d'animations tactiles v2 (Onde, Cascade, Tilt 3D, Spotlight, Fondu page, Deltas & Particules)
  function initMotionEngine() {
    document.body.classList.remove("nv-leaving");
    window.addEventListener("pageshow", () => document.body.classList.remove("nv-leaving"));

    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    // 1) Onde lumineuse (Ripple) sur boutons, cartes portail et onglets
    const RIPPLE_SEL = "button:not(.nrt-close), a.btn-link, .portal-card, .sum-tile, .chip, .cat-chip, .subcat-chip";
    document.addEventListener("pointerdown", e => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      const target = e.target && e.target.closest ? e.target.closest(RIPPLE_SEL) : null;
      if (!target || target.disabled) return;
      const cs = getComputedStyle(target);
      if (cs.position === "static") target.classList.add("nv-ripple-host");
      target.classList.add("nv-ripple-clip");
      const rect = target.getBoundingClientRect();
      if (rect.width < 16 || rect.height < 16) return;
      const size = Math.max(rect.width, rect.height) * 1.9;
      const rip = document.createElement("span");
      rip.className = "nv-ripple";
      rip.style.width = size + "px";
      rip.style.height = size + "px";
      rip.style.left = (e.clientX - rect.left) + "px";
      rip.style.top = (e.clientY - rect.top) + "px";
      target.appendChild(rip);
      setTimeout(() => { if (rip.parentNode) rip.parentNode.removeChild(rip); }, 540);
    }, { passive: true });

    // 1b) Badges flottants automatiques sur les boutons +/- de pièces (comptes.html)
    document.addEventListener("click", e => {
      const btn = e.target && e.target.closest ? e.target.closest(".coin-ctrl button") : null;
      if (!btn) return;
      const txt = (btn.textContent || "").trim();
      if (txt === "+" || txt === "-" || txt === "−") {
        const isPlus = txt === "+";
        spawnDelta(btn, isPlus ? "+1" : "−1", isPlus ? "gold" : "neg");
        const ctrl = btn.closest(".coin-ctrl");
        const inp = ctrl ? ctrl.querySelector("input") : null;
        if (inp) popElement(inp);
      }
    });

    // 2) Effet Tilt 3D + Spotlight arcanique suivant le curseur (PC / souris uniquement)
    const TILT_SEL = ".inst-card, .new-inst-card, .portal-card, .name-card, .kpi, .sum-tile, .mini-card";
    if (!window.matchMedia || window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      let activeTiltEl = null;
      let tiltRaf = null;
      let lastX = 0, lastY = 0;

      const clearTilt = el => {
        if (!el) return;
        el.classList.remove("nv-tilting");
        el.style.removeProperty("--rx");
        el.style.removeProperty("--ry");
      };

      document.addEventListener("pointermove", e => {
        if (e.pointerType !== "mouse") return;
        const card = e.target && e.target.closest ? e.target.closest(TILT_SEL) : null;
        if (activeTiltEl && activeTiltEl !== card) {
          clearTilt(activeTiltEl);
          activeTiltEl = null;
        }
        if (!card) return;
        activeTiltEl = card;
        lastX = e.clientX;
        lastY = e.clientY;
        if (!tiltRaf) {
          tiltRaf = requestAnimationFrame(() => {
            tiltRaf = null;
            if (!activeTiltEl) return;
            const r = activeTiltEl.getBoundingClientRect();
            if (r.width < 20 || r.height < 20) return;
            const px = lastX - r.left;
            const py = lastY - r.top;
            const nx = Math.max(-0.5, Math.min(0.5, px / r.width - 0.5));
            const ny = Math.max(-0.5, Math.min(0.5, py / r.height - 0.5));
            const maxDeg = r.width > 280 ? 3.2 : 4.2;
            activeTiltEl.style.setProperty("--mx", Math.round(px) + "px");
            activeTiltEl.style.setProperty("--my", Math.round(py) + "px");
            activeTiltEl.style.setProperty("--rx", (-ny * maxDeg * 2).toFixed(2) + "deg");
            activeTiltEl.style.setProperty("--ry", (nx * maxDeg * 2).toFixed(2) + "deg");
            activeTiltEl.classList.add("nv-tilting");
          });
        }
      }, { passive: true });

      document.documentElement.addEventListener("pointerleave", () => {
        if (activeTiltEl) { clearTilt(activeTiltEl); activeTiltEl = null; }
      }, false);
      window.addEventListener("blur", () => {
        if (activeTiltEl) { clearTilt(activeTiltEl); activeTiltEl = null; }
      });
    }

    // 3) Transition fondu fluide entre les pages internes
    document.addEventListener("click", e => {
      if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      const a = e.target && e.target.closest ? e.target.closest("nav.topnav a, a.portal-card, a#nevarisInstBar, a.btn-link") : null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const href = a.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("javascript:") || /^https?:/i.test(href)) return;
      if (a.classList.contains("active")) return;
      e.preventDefault();
      document.body.classList.add("nv-leaving");
      setTimeout(() => { location.href = a.href; }, 105);
    });

    // 4) Cascade douce automatique sur les grilles de cartes (initial + éléments ajoutés dynamiquement)
    const CARD_SEL = ".inst-card, .new-inst-card, .portal-card, .sum-tile, .name-card, .item-card, .coin-card, .attr-card, .mini-card, .tl-card, .kpi";
    function animateCards(root) {
      if (!root || !root.querySelectorAll) return;
      const cards = root.querySelectorAll(CARD_SEL);
      let idx = 0;
      cards.forEach(el => {
        if (el.dataset.nvAnimated) return;
        el.dataset.nvAnimated = "1";
        el.style.setProperty("--nv-d", Math.min(idx, 10) * 32 + "ms");
        el.classList.add("nv-anim-in");
        idx++;
      });
    }
    animateCards(document);

    if (typeof MutationObserver !== "undefined") {
      let mutRaf = null;
      const pendingNodes = new Set();
      const mo = new MutationObserver(muts => {
        for (const m of muts) {
          for (const n of m.addedNodes) {
            if (n.nodeType === 1) {
              const cn = typeof n.className === "string" ? n.className : "";
              if (cn.includes("nv-ripple") || cn.includes("nv-float-spark") || cn.includes("nv-burst-spark") || cn.includes("nv-delta") || cn.includes("fx-spark")) continue;
              pendingNodes.add(n);
            }
          }
        }
        if (!mutRaf && pendingNodes.size) {
          mutRaf = requestAnimationFrame(() => {
            mutRaf = null;
            let idx = 0;
            pendingNodes.forEach(n => {
              if (n.matches && n.matches(CARD_SEL) && !n.dataset.nvAnimated) {
                n.dataset.nvAnimated = "1";
                n.style.setProperty("--nv-d", Math.min(idx, 8) * 28 + "ms");
                n.classList.add("nv-anim-in");
                idx++;
              } else if (n.querySelectorAll) {
                animateCards(n);
              }
            });
            pendingNodes.clear();
          });
        }
      });
      mo.observe(document.body, { childList: true, subtree: true });
    }
  }

  function popElement(el) {
    if (!el) return;
    el.classList.remove("nv-pop");
    void el.offsetWidth;
    el.classList.add("nv-pop");
  }

  function spawnFloatSparks(x, y, glyphs = ["✨", "🪙"], count = 5) {
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (let i = 0; i < count; i++) {
      const sp = document.createElement("span");
      sp.className = "nv-float-spark";
      sp.textContent = glyphs[i % glyphs.length];
      sp.style.left = (x + (Math.random() - 0.5) * 28) + "px";
      sp.style.top = (y + (Math.random() - 0.5) * 14) + "px";
      sp.style.setProperty("--tx", Math.round((Math.random() - 0.5) * 70) + "px");
      sp.style.setProperty("--ty", Math.round(-36 - Math.random() * 48) + "px");
      document.body.appendChild(sp);
      setTimeout(() => { if (sp.parentNode) sp.parentNode.removeChild(sp); }, 840);
    }
  }

  function spawnBurstSparks(x, y, glyphs = ["✨", "✦"], count = 12, radius = 95) {
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (let i = 0; i < count; i++) {
      const sp = document.createElement("span");
      sp.className = "nv-burst-spark";
      sp.textContent = glyphs[i % glyphs.length];
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const dist = radius * (0.45 + Math.random() * 0.7);
      const dur = 0.65 + Math.random() * 0.35;
      sp.style.left = x + "px";
      sp.style.top = y + "px";
      sp.style.setProperty("--bx", Math.round(Math.cos(ang) * dist) + "px");
      sp.style.setProperty("--by", Math.round(Math.sin(ang) * dist - 14) + "px");
      sp.style.setProperty("--rot", Math.round((Math.random() - 0.5) * 240) + "deg");
      sp.style.setProperty("--dur", dur.toFixed(2) + "s");
      document.body.appendChild(sp);
      setTimeout(() => { if (sp.parentNode) sp.parentNode.removeChild(sp); }, Math.ceil(dur * 1000) + 60);
    }
  }

  function spawnDelta(elOrPt, text, kind = "gold") {
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let x = window.innerWidth * 0.5, y = window.innerHeight * 0.4;
    if (elOrPt && typeof elOrPt.getBoundingClientRect === "function") {
      const r = elOrPt.getBoundingClientRect();
      x = r.left + r.width / 2;
      y = r.top + 2;
    } else if (elOrPt && typeof elOrPt.x === "number") {
      x = elOrPt.x; y = elOrPt.y;
    }
    const el = document.createElement("span");
    el.className = "nv-delta " + (kind || "gold");
    el.textContent = String(text);
    el.style.left = Math.round(x) + "px";
    el.style.top = Math.round(y) + "px";
    document.body.appendChild(el);
    setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 920);
  }

  window.NevarisFX = { pop: popElement, sparks: spawnFloatSparks, burst: spawnBurstSparks, delta: spawnDelta };

  window.NevarisRP = {
    openDrawer: openRpDrawer,
    openCommandPalette,
    getWorld: getWorldState,
    setWorld: saveWorldState,
    applyTheme,
    refreshInstanceUI
  };

  window.addEventListener("storage", e => {
    if (e.key === WORLD_KEY) renderRpClockViews();
    else if (e.key === NOTES_KEY) {
      const notesEl = document.getElementById("rpNotesArea");
      if (notesEl && document.activeElement !== notesEl) {
        notesEl.value = e.newValue || "";
      }
    }
  });

  function scheduleSyncPoll() {
    clearTimeout(syncPollTimer);
    syncPollTimer = setTimeout(async () => {
      if (document.visibilityState === "visible") await pullFromServer(false);
      scheduleSyncPoll();
    }, syncBackoffMs);
  }

  function init() {
    initMotionEngine();
    createPwaBar();
    renderRpClockViews();
    initMobileEnhancements();
    createInstanceRibbon();
    connectDiceStreams(true);
    pullFromServer(true).finally(scheduleSyncPoll);
    pollAppManifest();
    setInterval(() => {
      if (document.visibilityState === "visible") pollAppManifest();
    }, 15000);
    window.addEventListener("focus", () => {
      syncBackoffMs = 2000;
      pullFromServer(false);
      pollAppManifest();
    });
    window.addEventListener("online", () => {
      syncBackoffMs = 2000;
      pullFromServer(true);
      connectDiceStreams(false);
      pollAppManifest();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        syncBackoffMs = 2000;
        pullFromServer(false);
        connectDiceStreams(false);
        pollAppManifest();
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

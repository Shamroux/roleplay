// Données financières officielles de la campagne Névaris (synchronisées en direct par comptes.html sans rechargement)
(function () {
  const SEED_VERSION = 18;

  const STARTER_VIERBREENA = {
    id: "char_vierbreena",
    name: "Vierbreena « La Cendreuse »",
    coins: { cronus: 331, cuivre: 3, bronze: 20 },
    moneyNotes: "• 40 écus de bronze dans l'ourlet intérieur de sa tunique.\n• 331 Cronus, 2 écus de cuivre, 80 bronzes en bourse (+150 Cronus prélevés du coffre à 09h48, -24 Cronus chez « L'Alcôve de Soie » à 10h30, +200 Cronus pris par Loana sur les coffres de Lyraël à 00h01 Jour 21).\n• Coffre fermé contenant ~700 Cronus restants en réserve chez Colin & Mélie (créé par Lyraël Soren au Jour 18).",
    items: [
      { id: "i1", name: "Chambre privée du Chaudron Percé", cat: "🏠 Maisons & Immobilier", qty: 1, val: 0, curr: "cronus", loc: "Val-du-Roi (Quartiers Noirs)", state: "Clé en laiton (mise à disposition par Bram)", notes: "Au bout du couloir à droite à l'étage du Chaudron Percé." },
      { id: "i_chest", name: "Coffre de réserve (~700 Cronus restants de Lyraël Soren)", cat: "💎 Objets de Valeur & Butin", qty: 1, val: 700, curr: "cronus", loc: "Chez Colin & Mélie (Pont-aux-Rats)", state: "Fermé sous le comptoir", notes: "Sur >1 000 Cronus créés par Singularité : 50 pris par Colin & Mélie, 2 par Tomas, 100 par Lyraël Soren, 150 prélevés par Vierbreena au Jour 19." },
      { id: "i2", name: "Tenue quasi-bourgeoise gris ardoise + ensemble sexy bleu nuit + bottillons", cat: "👗 Vêtements & Tenues", subcat: "🎭 Ensemble / Garde-robe", qty: 1, val: 12, curr: "cronus", loc: "Chambre QG / Équipé (bottillons)", state: "Usure 5/100", notes: "Longue tunique-manteau cintrée, col haut, boutons d'étain poli, bas de laine épaisse, ensemble soie & dentelle bleu nuit." },
      { id: "i3", name: "Garde-robe neuve « L'Aiguille d'Argent » (Vierbreena)", cat: "👗 Vêtements & Tenues", subcat: "🎭 Ensemble / Garde-robe", qty: 1, val: 42, curr: "cronus", loc: "Équipé (robe gris perle + ensemble bordeaux rubis) & Armoire QG", state: "Neuf", notes: "1 robe gris perle (portée), 1 robe prune, 2 robes de soirée (émeraude & bleu nuit), 3 culottes soie (+1 noire dentelle), 2 ensembles sexy (noir & bordeaux rubis [porté]), 4 robes de nuit, 1 chemise de nuit." },
      { id: "ly_3", name: "Robe d'apparat « Nocturne de Saphir »", cat: "👗 Vêtements & Tenues", subcat: "👗 Robe", qty: 1, val: 34, curr: "cronus", loc: "Armoire chambre QG", state: "Neuf (Grand Luxe)", notes: "Offerte et déposée par Lyraël Soren (Jour 18). Velours lourd bleu nuit à reflets, perles de nacre, coupe impériale." },
      { id: "ly_4", name: "Grand manteau-cape d'hiver de Haute-Ville", cat: "👗 Vêtements & Tenues", subcat: "🧥 Manteau / Cape", qty: 1, val: 22, curr: "cronus", loc: "Armoire chambre QG", state: "Neuf (Grand Luxe)", notes: "Offert et déposé par Lyraël Soren (Jour 18). Laine fine d'Aethelgard bordée d'hermine grise, doublée soie pourpre, agrafes d'argent massif." },
      { id: "ly_5", name: "Bottines de ville cuir souple noir doublées fourrure", cat: "👗 Vêtements & Tenues", subcat: "👢 Chaussures / Bottes", qty: 1, val: 6, curr: "cronus", loc: "Chambre du QG (pied du lit)", state: "Neuf", notes: "Offertes par Lyraël Soren (Jour 18). Talon bas discret et stable, semelle silencieuse." },
      { id: "ly_6", name: "Bottines d'apparat cuir noir verni & velours bleu nuit", cat: "👗 Vêtements & Tenues", subcat: "👢 Chaussures / Bottes", qty: 1, val: 9, curr: "cronus", loc: "Armoire chambre QG", state: "Neuf (Grand Luxe)", notes: "Offertes par Lyraël Soren (Jour 18). Fin liseré de fil d'argent à la cheville, assorties à la Nocturne de Saphir." },
      { id: "ly_7", name: "Bottes montantes fourrées d'hiver", cat: "👗 Vêtements & Tenues", subcat: "👢 Chaussures / Bottes", qty: 1, val: 8, curr: "cronus", loc: "Chambre du QG (pied du lit)", state: "Neuf", notes: "Offertes par Lyraël Soren (Jour 18). Cuir sombre ciré contre la boue et le gel jusqu'à mi-mollet." },
      { id: "ly_8", name: "Ensemble soie & dentelle « Nuit de Velours »", cat: "👗 Vêtements & Tenues", subcat: "👙 Sous-vêtements / Lingerie", qty: 1, val: 8, curr: "cronus", loc: "Armoire chambre QG", state: "Neuf (Grand Luxe)", notes: "Offert par Lyraël Soren (Jour 18). Soie bleu saphir profond et dentelle noire fine de Val-Céleste." },
      { id: "ly_9", name: "Chaînettes fines en argent pur pour le corps", cat: "👗 Vêtements & Tenues", subcat: "💍 Accessoire / Bijou de corps", qty: 1, val: 8, curr: "cronus", loc: "Chambre du Chaudron Percé (sachet sur le bureau)", state: "Neuf", notes: "Offertes par Lyraël Soren (Jour 18, « L'Alcôve de Soie »). Portées directement à même la peau nue." },
      { id: "ly_10", name: "« Double Étreinte » (accessoire intime verre & argent)", cat: "💎 Objets de Valeur & Butin", qty: 1, val: 5, curr: "cronus", loc: "Armoire chambre QG", state: "Neuf", notes: "Offert par Lyraël Soren (Jour 18, « L'Alcôve de Soie »). Verre soufflé transparent et argent fin pour deux partenaires." },
      { id: "al_1", name: "Jeu complet de menottes gainées de soie noire & velours pourpre", cat: "💎 Objets de Valeur & Butin", qty: 1, val: 10, curr: "cronus", loc: "Sacoche de Lina (sur soi)", state: "Neuf", notes: "Poignets & chevilles + chaînette amovible et petite clé d'argent. Acheté à « L'Alcôve de Soie » (Jour 19)." },
      { id: "al_2", name: "Paire d'olives intimes « L'Éveil Secret » (verre soufflé & argent)", cat: "💎 Objets de Valeur & Butin", qty: 2, val: 12, curr: "cronus", loc: "Sacoche de Lina (sur soi)", state: "Neuf", notes: "Deux olives discrètes portables en journée. Achetées à « L'Alcôve de Soie » (Jour 19)." },
      { id: "al_3", name: "Flacon d'huile chauffante ambre & jasmin", cat: "🎒 Consommables & Outils", qty: 1, val: 2, curr: "cronus", loc: "Sacoche de Lina (sur soi)", state: "Neuf", notes: "Acheté à « L'Alcôve de Soie » (Jour 19)." },
      { id: "i5", name: "Robe bordeaux sombre, cape noire réversible & cape couleur suie", cat: "👗 Vêtements & Tenues", subcat: "👗 Robe", qty: 1, val: 8, curr: "cronus", loc: "Chambre du Chaudron Percé", state: "Usure 5-60/100", notes: "Plus ancienne tunique et braies rapiécées mises de côté." },
      { id: "i6", name: "Canne-épée-parapluie en acier bleui", cat: "⚔️ Armes & Équipement", qty: 1, val: 25, curr: "cronus", loc: "Équipé sur soi", state: "Excellent", notes: "Fût laqué noir, parapluie soie huilée à bouton-poussoir, lame d'estoc rasoir." },
      { id: "i7", name: "Arbalète de poing + 4 carreaux", cat: "⚔️ Armes & Équipement", qty: 1, val: 18, curr: "cronus", loc: "Chambre / Sur soi", state: "Chargée", notes: "Prise sous le bureau de Kaelen." },
      { id: "i8", name: "Poignard court en acier (de Vane)", cat: "⚔️ Armes & Équipement", qty: 1, val: 4, curr: "cronus", loc: "Chambre / Ceinture", state: "Usure 15/100", notes: "Fourreau dissimulé à la ceinture." },
      { id: "i9", name: "Bague en argent gravé", cat: "💎 Objets de Valeur & Butin", qty: 1, val: 2.5, curr: "cronus", loc: "Équipé sur soi", state: "Neuf", notes: "Paire achetée 5 Cronus chez Maître Khorum-Bryn, assortie à celle de Lina." },
      { id: "i10", name: "Carnet de comptes noir & faux laissez-passer de Kaelen", cat: "💎 Objets de Valeur & Butin", qty: 1, val: 10, curr: "cronus", loc: "Butin / Besace", state: "Intact", notes: "Noms de receleurs, passeurs et 2 gardes corrompus (Halden & Varek)." },
      { id: "i11", name: "Fiole de « Larmes de Pavot » (somnifère)", cat: "🎒 Consommables & Outils", qty: 3, val: 1, curr: "cronus", loc: "Besace", state: "3 doses", notes: "Somnifère concentré." },
      { id: "i12", name: "Outils & réserves (crochetage, teinture, silex, collier+clé)", cat: "🎒 Consommables & Outils", qty: 1, val: 1, curr: "cronus", loc: "Chambre du Chaudron Percé", state: "Usagé", notes: "Tige de fer tordue, teinture désinfectante presque vide, silex, suif, collier en fer + clé unique." }
    ],
    transactions: [
      { id: "t_j21_coffre", type: "in", amt: 200, curr: "cronus", date: "Jour 21 (00h01)", note: "Prélèvement de 200 Cronus par Loana sur les coffres de Lyraël (reste 4 800 Cronus aux Crocs-de-Fer)", ts: 1700001000000 },
      { id: "t_j19_alcove", type: "out", amt: 24, curr: "cronus", date: "Jour 19 (10h30)", note: "Achats chez « L'Alcôve de Soie » (menottes complètes 10 Cr, 2 olives L'Éveil Secret 12 Cr, huile chauffante 2 Cr)", ts: 1700000950000 },
      { id: "t_j19_ret", type: "in", amt: 150, curr: "cronus", date: "Jour 19 (09h48)", note: "Prélèvement de 150 Cronus sur le coffre chez Colin & Mélie (reste ~700 Cronus au coffre)", ts: 1700000900000 },
      { id: "t_j18_soup", type: "out", amt: 3, curr: "cuivre", date: "Jour 18 (16h05)", note: "Souper tôt avec Lina (tourte, rôti aux pommes, vin & cidre)", ts: 1700000800000 },
      { id: "t1", type: "out", amt: 15, curr: "cuivre", date: "Jours 13–18", note: "Repas avec Lina (-1 Cronus, 5 cuivres)", ts: 1700000400000 },
      { id: "t_j12_dej", type: "out", amt: 2.2, curr: "cuivre", date: "Jour 12 (12h05)", note: "Déjeuner avec Lina (-2 cuivres, 20 bronzes)", ts: 1700000300000 },
      { id: "t_j12_cap", type: "out", amt: 30, curr: "cronus", date: "Jour 12 (09h13)", note: "Capital boutique confié à Colin & Mélie", ts: 1700000200000 },
      { id: "t_j11_chiens", type: "in", amt: 22, curr: "cuivre", date: "Jour 11 (19h50)", note: "2 Cronus, 2 cuivres pris aux Chiens de Cuivre par Séréna Vance", ts: 1700000100000 }
    ],
    obligations: [
      { id: "ob_colin_part", type: "income", target: "Colin & Mélie (Échoppe Pont-aux-Rats)", amt: 0, curr: "cronus", note: "20 % des bénéfices nets (80 % pour eux, 0 % si perte) sur 80 Cronus investis (30 de Vierbreena + 50 du coffre)." }
    ]
  };

  const STARTER_LYRAEL = {
    id: "char_lyrael_soren",
    name: "Lyraël Soren",
    coins: { cronus: 0, cuivre: 0, bronze: 0 },
    moneyNotes: "• 100 Cronus pris dans le coffre matérialisé par Singularité chez Colin & Mélie (Jour 18, 11h17).\n• -87 Cronus chez « L'Aiguille d'Argent » (11h48) et -13 Cronus chez « L'Alcôve de Soie » (12h04) — tous les achats ont été déposés dans la chambre pour Vierbreena (12h34).\n• A dissipé le clone et rendu son corps à Vierbreena à 13h21 (`0 Cronus` en bourse).",
    items: [
      { id: "ly_2", name: "Petites feuilles de parchemin / Tracé à l'encre", cat: "🎒 Consommables & Outils", qty: 1, val: 0, curr: "cronus", loc: "Poche intérieure (corps commun)", state: "Support magique", notes: "Utilisées pour tracer et stocker des sorts de l'Art du Tracé." }
    ],
    transactions: [
      { id: "t_ly_3", type: "out", amt: 13, curr: "cronus", date: "Jour 18 (12h04)", note: "Achats chez « L'Alcôve de Soie » (Chaînettes en argent + Double Étreinte)", ts: 1700000700000 },
      { id: "t_ly_2", type: "out", amt: 87, curr: "cronus", date: "Jour 18 (11h48)", note: "Achats grand luxe chez « L'Aiguille d'Argent » (Nocturne de Saphir, manteau-cape, 3 paires de bottes, Nuit de Velours)", ts: 1700000600000 },
      { id: "t_ly_1", type: "in", amt: 100, curr: "cronus", date: "Jour 18 (11h17)", note: "Retrait du coffre créé par Singularité pour achats au Quartier Marchand", ts: 1700000500000 }
    ],
    obligations: []
  };

  const STARTER_SERENA = {
    id: "char_serena_vance",
    name: "Séréna Vance",
    coins: { cronus: 0, cuivre: 0, bronze: 0 },
    moneyNotes: "• A reversé les 2 Cronus, 2 cuivres pris sur les Chiens de Cuivre (Jour 11) directement à Vierbreena.\n• Sa tenue a été achetée au Quartier Marchand sur la caisse de Bram (10 Cronus et 2 cuivres au total, Jour 11).",
    items: [
      { id: "se_1", name: "Ensemble en voile de soie noire transparent & dentelle", cat: "👗 Vêtements & Tenues", subcat: "👙 Sous-vêtements / Lingerie", qty: 1, val: 3, curr: "cronus", loc: "Chambre du Chaudron Percé", state: "Neuf", notes: "Acheté chez « Aux Dentelles de Val-du-Roi » (financé par Bram)." },
      { id: "se_2", name: "Pantalon ample renforcé, bottes silencieuses & bandes de lin", cat: "👗 Vêtements & Tenues", subcat: "👖 Pantalon / Jupe", qty: 1, val: 7.2, curr: "cronus", loc: "Chambre du Chaudron Percé", state: "Neuf", notes: "Acheté chez « Le Baudrier d'Or » (7 Cronus, 2 cuivres) ; bottes montantes souples à semelle plate silencieuse." }
    ],
    transactions: [
      { id: "t_se_1", type: "in", amt: 22, curr: "cuivre", date: "Jour 11 (19h50)", note: "Prise sur les Chiens de Cuivre (reversée à Vierbreena)", ts: 1700000100000 }
    ],
    obligations: []
  };

  const STARTER_LOANA = {
    id: "char_loana",
    name: "Loana",
    coins: { cronus: 0, cuivre: 0, bronze: 0 },
    moneyNotes: "• Conscience Haute-Elfe : partage la bourse et la garde-robe de Vierbreena lors de ses sorties au Quartier Marchand.\n• Connue de Madame Clarisse Dorel (« L'Aiguille d'Argent », affiliée aux Démons Masqués).",
    items: [
      { id: "lo_1", name: "Tenues bourgeoises / robes de « L'Aiguille d'Argent » (accès partagé)", cat: "👗 Vêtements & Tenues", subcat: "🎭 Ensemble / Garde-robe", qty: 1, val: 0, curr: "cronus", loc: "Chambre du Chaudron Percé", state: "Partagé avec Vierbreena", notes: "Emprunte la tenue gris ardoise ou les robes neuves sous son apparence de Haute-Elfe (1m86, peau blanche, cheveux blonds)." }
    ],
    transactions: [],
    obligations: []
  };

  const STARTER_MIRHA = {
    id: "char_mirha",
    name: "Mirha",
    coins: { cronus: 0, cuivre: 0, bronze: 0 },
    moneyNotes: "• Conscience protectrice interne (première fausse identité utilisée en ville) ; ne détient pas de bourse séparée.",
    items: [],
    transactions: [],
    obligations: []
  };

  const STARTER_LINA = {
    id: "char_lina",
    name: "Lina",
    coins: { cronus: 0, cuivre: 0, bronze: 0 },
    moneyNotes: "• Affranchie de fait par Vierbreena (collier de fer retiré dès le retour aux Quartiers Noirs ; détient la clé unique).\n• Téléportée de force par Lyraël Soren au Jour 20 (19h49) devant le QG des Démons Masqués (à 9j à cheval de Val-du-Roi).",
    items: [
      { id: "li_1", name: "Garde-robe neuve « L'Aiguille d'Argent » (Lina)", cat: "👗 Vêtements & Tenues", subcat: "🎭 Ensemble / Garde-robe", qty: 1, val: 12, curr: "cronus", loc: "Sac de voyage (chez Colin & Mélie)", state: "Neuf", notes: "1 robe laine douce bleu-gris, 1 robe de salon velours bordeaux sombre, 2 ensembles soie & dentelle (ivoire & prune), 1 chemise de nuit soie prune." },
      { id: "li_2", name: "Robe de laine bleu nuit bourgeoise, châle chaud & bottines propres", cat: "👗 Vêtements & Tenues", subcat: "👗 Robe", qty: 1, val: 5, curr: "cronus", loc: "Chez Colin & Mélie / Portée", state: "Bon état", notes: "Première tenue achetée avec Vierbreena au Quartier Marchand." },
      { id: "li_3", name: "Bague en argent gravé", cat: "💎 Objets de Valeur & Butin", qty: 1, val: 2.5, curr: "cronus", loc: "Équipé sur soi", state: "Neuf", notes: "Assortie à celle de Vierbreena (« Aux Feux de Séléné »)." },
      { id: "li_5", name: "Garde-robe confortable d'invitée (offerte au QG de Zorath Kharn)", cat: "👗 Vêtements & Tenues", subcat: "🎭 Ensemble / Garde-robe", qty: 1, val: 10, curr: "cronus", loc: "Suite d'angle (3e étage du QG des Démons Masqués)", state: "Neuf", notes: "2 robes souples en laine douce (ivoire & vert sauge), 1 grand châle chaud, 2 chemises de nuit amples en lin doux, sous-vêtements en coton fin et chaussons fourrés." },
      { id: "li_4", name: "Cahiers et feuillets d'apprentissage (Lecture/Écriture : 25/100)", cat: "🎒 Consommables & Outils", qty: 1, val: 0, curr: "cronus", loc: "Val-du-Roi", state: "En cours", notes: "Leçons quotidiennes avec Vierbreena et Bram." }
    ],
    transactions: [],
    obligations: []
  };

  const STARTER_COLIN_MELIE = {
    id: "char_colin_melie",
    name: "Colin & Mélie",
    coins: { cronus: 50, cuivre: 0, bronze: 0 },
    moneyNotes: "• 50 Cronus en caisse (pris dans le coffre de Lyraël Soren au Jour 18 pour acheter de gros stocks d'hiver).\n• Les 30 Cronus initiaux confiés par Vierbreena au Jour 12 ont servi à retaper et lancer l'échoppe du Pont-aux-Rats.\n• Gardent aussi sous le comptoir le coffre fermé d'environ 850 Cronus appartenant à Vierbreena.",
    items: [
      { id: "cm_1", name: "Échoppe d'herbes, fruits secs & tisanes + premier stock", cat: "🏠 Maisons & Immobilier", qty: 1, val: 30, curr: "cronus", loc: "Secteur du Pont-aux-Rats (Quartiers Noirs)", state: "Ouverte / Rénovée", notes: "Ancien local de cuir retapé avec devanture en bois sombre, pommes et herbes séchées." }
    ],
    transactions: [
      { id: "t_cm_2", type: "in", amt: 50, curr: "cronus", date: "Jour 18 (11h14)", note: "Complément de capital pris dans le coffre de Lyraël Soren (contrat 20 %)", ts: 1700000450000 },
      { id: "t_cm_1", type: "in", amt: 30, curr: "cronus", date: "Jour 12 (09h13)", note: "Capital initial confié par Vierbreena (« L'Héritière »)", ts: 1700000200000 }
    ],
    obligations: [
      { id: "ob_cm_1", type: "expense", target: "Vierbreena (« L'Héritière »)", amt: 0, curr: "cronus", note: "20 % des bénéfices nets pour Vierbreena, 80 % pour Colin & Mélie (0 % si perte)." }
    ]
  };

  const STARTER_ACCOUNTS = [
    STARTER_VIERBREENA,
    STARTER_LYRAEL,
    STARTER_SERENA,
    STARTER_LOANA,
    STARTER_MIRHA,
    STARTER_LINA,
    STARTER_COLIN_MELIE
  ];

  const payload = {
    seedVersion: SEED_VERSION,
    accounts: STARTER_ACCOUNTS
  };

  window.__NEVARIS_COMPTES_PAYLOAD__ = payload;
  if (typeof window.__onNevarisComptesLive === "function") {
    window.__onNevarisComptesLive(payload);
  }
})();

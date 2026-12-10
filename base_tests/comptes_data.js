// Base de données FICTIVE pour la Base de Tests (aucun lien avec la vraie campagne)
window.NEVARIS_COMPTES_DATA = {
  SEED_VERSION: 2,
  STARTER_ACCOUNTS: [
    {
      id: "acc_test_alpha",
      name: "Testeur Alpha",
      coins: { cronus: 25, cuivre: 15, bronze: 50 },
      moneyNotes: "Bourse d'essai : 25 Cronus, 15 cuivres et 50 bronzes pour tester les transactions et transferts.",
      outfits: [
        { id: "of_test_1", name: "Tenue d'essai quotidienne", itemIds: ["it_test_2", "it_test_3", "it_test_1"] }
      ],
      items: [
        {
          id: "it_test_1",
          name: "Épée d'entraînement",
          cat: "⚔️ Armes & Équipement",
          qty: 1,
          val: 5,
          curr: "cronus",
          loc: "Équipé sur soi",
          state: "Neuf",
          notes: "Objet de test pour essayer les boutons +1, −1, Transférer, Vendre et Modifier."
        },
        {
          id: "it_test_2",
          name: "Tunique d'essai turquoise",
          cat: "👗 Vêtements & Tenues",
          subcat: "👕 Chemise / Haut / Tunique",
          qty: 1,
          val: 2,
          curr: "cronus",
          loc: "Équipé sur soi",
          state: "Propre",
          notes: "Exemple de vêtement avec sous-catégorie."
        },
        {
          id: "it_test_3",
          name: "Bottes de test en cuir",
          cat: "👗 Vêtements & Tenues",
          subcat: "👢 Chaussures / Bottes",
          qty: 1,
          val: 3,
          curr: "cronus",
          loc: "Équipé sur soi",
          state: "Neuf",
          notes: "Exemple de chaussures."
        },
        {
          id: "it_test_4",
          name: "Cabane de test",
          cat: "🏠 Maisons & Immobilier",
          qty: 1,
          val: 100,
          curr: "cronus",
          loc: "Zone de Test",
          state: "Propriété",
          notes: "Exemple de bien immobilier pour tester le calcul du patrimoine."
        }
      ],
      transactions: [
        { type: "in", amt: 25, curr: "cronus", note: "Dotation initiale (Base de Tests)", date: "Test J1" }
      ],
      obligations: []
    },
    {
      id: "acc_test_beta",
      name: "Testeur Bêta",
      coins: { cronus: 50, cuivre: 30, bronze: 0 },
      moneyNotes: "Deuxième personnage fictif pour tester les transferts d'argent et d'objets entre personnages.",
      items: [
        {
          id: "it_test_5",
          name: "Cape de test émeraude",
          cat: "👗 Vêtements & Tenues",
          subcat: "🧥 Manteau / Cape / Veste",
          qty: 1,
          val: 8,
          curr: "cronus",
          loc: "Équipé sur soi",
          state: "Neuf",
          notes: "Vêtement d'essai transférable vers Testeur Alpha."
        },
        {
          id: "it_test_6",
          name: "Gemme factice de test",
          cat: "💎 Objets de Valeur & Butin",
          qty: 2,
          val: 10,
          curr: "cronus",
          loc: "Besace",
          state: "Intact",
          notes: "Pour tester la vente ou le transfert partiel (×2)."
        }
      ],
      transactions: [
        { type: "in", amt: 50, curr: "cronus", note: "Capital de test", date: "Test J1" }
      ],
      obligations: []
    }
  ]
};

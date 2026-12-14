---
tags: [iremotech, monetization, trialEligible, proState_r, sf_pro, switchToProByVision, proBadge, proK, notpro]
source: CLAUDE.md
---

# Compte professionnel - seulement « pro…

**Compte PROFESSIONNEL : seulement « PRO vérifié », JAMAIS « pas pro » (04/12/2026)** : la 1re version lisait l'indicateur `monetization` du statut Instagram (vert = pro, alerte = « pas pro ») et affichait « PAS PRO » — FAUX : relevé le jour même sur 218 comptes de l'agence, tous professionnels d'après le propriétaire (« normalement ils sont tous en pro ») : 165 en alerte, 53 inconnus, AUCUN vert. « monetization » en alerte veut seulement dire « pas monétisable ». Règle : `trialEligible` renvoie `true` (vert) ou `null`, jamais `false` ; `proState(r)` = `true` (vérifié : statut vert, ou marque `__sf_pro__` posée quand `switchToProByVision` a vu le compte professionnel sur l'iPhone) ou inconnu. Suivi des comptes : badge « PRO » seulement (`proBadge`), menu « Tous les comptes / 💼 Pro vérifié / Pro pas encore vérifié » (`proK`, segments `pro` / `notpro` = `proState !== true`, `menu: true`), colonne « Pro vérifié » de l'export. Ne JAMAIS bloquer ni prévenir sur « compte pas professionnel » d'après le statut.

## Liens

- Rubrique : [[iRemoTech]]
- Voir aussi : [[Création de comptes]] · [[Passage en compte professionnel]] · [[« 💼 Passer en pro » en un clic]]

---
tags: [scaleflow, iremotech]
source: CLAUDE.md
---

# « 💼 Passer en pro » EN UN CLIC

**« 💼 Passer en pro » EN UN CLIC (demande du propriétaire, 04/12/2026 : « directement je clique sur le compte, je peux le mettre en pro »)** : bouton de la fiche d'un compte du Suivi (visible tant que `proState(r) !== true`) et des comptes cochés (`IrtCrm.tsx`, `onLaunch('pro')`) → `launchOn('pro', …)` de `BlowAutoPilot.tsx` LANCE tout de suite, sans changer d'écran : `runSetup(only, { pfp: false, bio: false, pro: true })` (`over` impose les cases pour ce lancement seulement ; refusé avec un message si une automatisation tourne sur ce PC ; sur le serveur si « ☁ Sur le serveur » est le réglage courant, toujours « maintenant »). Passage en pro seul = la page « Edit profile » n'est jamais ouverte (`setupProfileByVision` sauté quand ni photo ni bio, PC et serveur). Enchaînement « passer en pro puis Reel d'essai » : option `over.proFirst` / `ServerOpts.proFirst` du moteur, PLUS proposée dans l'interface (la case de « Reposter en Trial » a été retirée le 04/12/2026 à la demande du propriétaire : « ça non, normalement ils sont tous en pro ») : dans la boucle de posting (PC `run` ET `postingPhone` du serveur — à garder identiques), `switchToProByVision` UNE fois par compte juste après l'ouverture du compte, seulement pour un Reel avec l'option Trial ; raté → `NO_PRO`, les posts de ce compte sont comptés ratés et RIEN n'est publié ; réussi → marque `__sf_pro__`.

## Liens

- Rubrique : [[iRemoTech]]
- Voir aussi : [[Passage en compte PROFESSIONNEL]] · [[LIEN EN BIO]] · [[iRemoTech — création de comptes]] · [[Compte PROFESSIONNEL - seulement « PRO vérifié », JAMAIS « pas pro »]] · [[« 🧪 Reposter en Trial »]] · [[« Reposter en Trial » — marché des descriptions]]
- Fichiers : `desktop-app/src/components/IrtCrm.tsx`, `desktop-app/src/pages/BlowAutoPilot.tsx`

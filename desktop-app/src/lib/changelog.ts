// Notes de mise à jour affichées aux utilisateurs (plus récente en premier).
// Chaque mise à jour visible de l'app = une entrée ici, en français ET en anglais.
// La plus récente déclenche la notif « ScaleFlow mis à jour » une fois par
// utilisateur ; les 3 premières sont listées au clic sur la pastille « MAJ »
// et publiées dans version.json (récap affiché avant même de rafraîchir).
export interface ChangelogEntry {
  id: string                 // unique, ex. date ISO (+ suffixe si plusieurs le même jour)
  date: string               // AAAA-MM-JJ
  title: { fr: string; en: string }
  items: { fr: string[]; en: string[] }
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    id: '2026-12-25',
    date: '2026-12-25',
    title: { fr: 'Stats : plus de faux « compte introuvable »', en: 'Stats: no more false “account not found”' },
    items: {
      fr: [
        'Quand HikerAPI n’a plus de crédit, les comptes ne sont plus affichés « Compte introuvable ». ScaleFlow lit alors les stats par Trendlytic, tout seul (plus lent : environ 1 min pour 2 comptes, 2 jetons par compte).',
        'Les comptes marqués « introuvables » à tort pendant la panne sont relus automatiquement à l’ouverture de la page. HikerAPI reprend dès qu’il a de nouveau du crédit.',
      ],
      en: [
        'When HikerAPI is out of credit, accounts are no longer shown as “Account not found”. ScaleFlow then reads the stats through Trendlytic on its own (slower: about 1 min for 2 accounts, 2 tokens per account).',
        'Accounts wrongly marked “not found” during the outage are re-read automatically when the page opens. HikerAPI takes over again as soon as it has credit.',
      ],
    },
  },
  {
    id: '2026-12-17',
    date: '2026-12-17',
    title: { fr: 'Story CTA : seulement les comptes éligibles', en: 'CTA Story: eligible accounts only' },
    items: {
      fr: [
        'Nouvelle règle, à activer dans l’écran Story CTA : la Story CTA ne part que sur les comptes qui ont déjà fait un Reel à 2 000 vues (seuil réglable). Un compte qui l’atteint reste éligible à vie.',
        'Les comptes pas encore éligibles sont laissés de côté et le journal le dit. La règle est commune à toute l’équipe et vaut aussi pour les routines et les presets du serveur.',
        'Désactivée par défaut : sans rien toucher, la Story CTA part sur tous les comptes cochés, comme avant.',
      ],
      en: [
        'New rule, to turn on in the CTA Story screen: the CTA Story only goes to accounts that have already made a Reel with 2,000 views (adjustable threshold). An account that reaches it stays eligible for good.',
        'Accounts not yet eligible are left aside and the log says so. The rule is shared by the whole team and also applies to server routines and presets.',
        'Off by default: if you change nothing, the CTA Story goes to every checked account, as before.',
      ],
    },
  },
  {
    id: '2026-12-16b',
    date: '2026-12-16',
    title: { fr: 'Banque : chaque vidéo a son nom', en: 'Bank: each video has its own name' },
    items: {
      fr: [
        'Genjutsu ne donne plus le même numéro à deux vidéos différentes. Ça arrivait quand plusieurs rendus finissaient en même temps, ou quand une modèle avait plus de 1 000 fichiers : leurs copies se retrouvaient mélangées dans une seule pile.',
        'Banque : quand des vidéos différentes portent déjà le même nom, un bandeau le signale. « Séparer les vidéos » donne un nom à chacune et range chaque copie avec sa vidéo, reconnue à l’image. Aucun fichier n’est modifié ni supprimé.',
      ],
      en: [
        'Genjutsu no longer gives the same number to two different videos. It happened when several renders finished at the same time, or when a model had more than 1,000 files: their copies ended up mixed in a single stack.',
        'Bank: when different videos already share a name, a banner says so. “Separate the videos” gives each one its own name and files each copy with its video, recognised from its picture. No file is modified or deleted.',
      ],
    },
  },
  {
    id: '2026-12-16',
    date: '2026-12-16',
    title: { fr: 'Spoof : jamais deux copies pareilles', en: 'Spoof: never two identical copies' },
    items: {
      fr: [
        'Les copies d’un même fichier ne tombent plus jamais sur les mêmes réglages : chaque copie d’une vidéo a son zoom et son début à elle, chaque copie d’une photo son zoom à elle. Avant, les réglages étaient tirés au hasard et deux copies pouvaient se retrouver avec les mêmes images.',
        'Valable partout où une copie est créée : « Spoofer en copies » de la Banque, Studio, versions Genjutsu, copies des Trials.',
        'Les copies sont numérotées à la suite d’un lancement à l’autre (copie 6, 7, 8… au lieu de repartir à 1).',
      ],
      en: [
        'Copies of the same file never get the same settings any more: each copy of a video has its own zoom and its own start, each copy of a photo its own zoom. Before, settings were drawn at random and two copies could end up with the same frames.',
        'Applies everywhere a copy is created: “Spoof into copies” in the Bank, Studio, Genjutsu versions, Trial copies.',
        'Copies are numbered on from one run to the next (copy 6, 7, 8… instead of starting again at 1).',
      ],
    },
  },
  {
    id: '2026-12-15b',
    date: '2026-12-15',
    title: { fr: 'Copies : seulement quand tu spoofes', en: 'Copies: only when you spoof' },
    items: {
      fr: [
        'Story CTA : quand la dernière copie d’une photo est publiée, ScaleFlow ne refait plus de copies tout seul. Le journal le signale, et les copies se refont par « Spoofer en copies » dans la Banque.',
      ],
      en: [
        'CTA Story: when the last copy of a photo is posted, ScaleFlow no longer makes new copies on its own. The log says so, and copies are made again with “Spoof into copies” in the Bank.',
      ],
    },
  },
  {
    id: '2026-12-15',
    date: '2026-12-15',
    title: { fr: 'Bilan du posting allégé', en: 'Lighter posting report' },
    items: {
      fr: [
        'Bilan du posting : le bloc « Vus sur Instagram » et la colonne du même nom sont retirés. Il reste les Reels publiés, les comptes avec un Reel et les Story CTA.',
        'La relecture automatique des profils après un posting est retirée : plus de lecture de stats en plus.',
      ],
      en: [
        'Posting report: the “Seen on Instagram” block and column are removed. Reels posted, accounts with a Reel and CTA Stories remain.',
        'The automatic profile re-read after a posting is removed: no extra stats reads.',
      ],
    },
  },
  {
    id: '2026-12-14',
    date: '2026-12-14',
    title: { fr: 'iRemoTech : bilan du posting sur 24 h', en: 'iRemoTech: 24-hour posting report' },
    items: {
      fr: [
        'Accueil iRemoTech : carte « 📊 Posting — dernières 24 h » avec les Reels publiés, ceux retrouvés sur Instagram, les comptes sans Reel et les Story CTA faites, par groupe d’iPhones.',
        'Suivi des comptes : nouvelle vue « 📊 Bilan » (dernières 24 h, aujourd’hui ou hier), par groupe, marché ou iPhone, avec un objectif de Reels par compte.',
        'Chaque Reel publié est comparé au profil Instagram : « vu », « pas vu » ou « à vérifier ». Une Story publiée est notée en ligne avec le lien, sans le lien, ou plus en ligne.',
        'Vérification automatique : après un posting, le profil des comptes publiés est relu tout seul (réglable dans la vue Bilan).',
        '« 🧯 À rattraper » : les comptes sans Reel, sans Story CTA ou avec un échec, et un bouton qui prépare le lancement sur ces comptes.',
        '« 📋 Copier le bilan » : une ligne Reels et une ligne Story CTA par groupe, prêtes à coller.',
      ],
      en: [
        'iRemoTech home: “📊 Posting — last 24 h” card with Reels posted, those found on Instagram, accounts with no Reel and CTA Stories done, per iPhone group.',
        'Account tracking: new “📊 Report” view (last 24 h, today or yesterday), by group, market or iPhone, with a Reels-per-account target.',
        'Each posted Reel is compared with the Instagram profile: “seen”, “not seen” or “to check”. A posted Story is marked live with the link, without the link, or no longer live.',
        'Automatic check: after a posting, the profile of posted accounts is read again on its own (can be switched off in the Report view).',
        '“🧯 To catch up”: accounts with no Reel, no CTA Story or a failure, and a button that prepares the launch on those accounts.',
        '“📋 Copy the report”: one Reels line and one CTA Story line per group, ready to paste.',
      ],
    },
  },
  {
    id: '2026-12-12c',
    date: '2026-12-12',
    title: { fr: 'Comptes : lien en bio et Bridge visibles', en: 'Accounts: link in bio and Bridge shown' },
    items: {
      fr: [
        'Suivi des comptes et Comptes Instagram : pastille « 🔗 en bio » quand le lien CTA est dans la bio Instagram, « 🔗 autre lien » sinon.',
        'Pastille « 🌉 Bridge » quand la page GetMySocial du lien est en mode Bridge, « ⚠ page absente » quand le lien ne mène à aucune page.',
        'Lien en bio : un lien sans page GetMySocial active n’est jamais mis en bio.',
        '« 🔗 en bio » s’affiche dès que l’automatisation a mis le lien, sans attendre la lecture des stats.',
        'Lien en bio plus fiable : adresse relue sans être cachée par le point du dernier toucher, enregistrement attendu plus longtemps, bouton « Edit profile » retrouvé même caché par la bulle AssistiveTouch.',
      ],
      en: [
        'Account tracking and Instagram accounts: « 🔗 in bio » chip when the CTA link is in the Instagram bio, « 🔗 other link » otherwise.',
        '« 🌉 Bridge » chip when the link’s GetMySocial page is in Bridge mode, « ⚠ no page » when the link leads to no page.',
        'Link in bio: a link without an active GetMySocial page is never put in bio.',
        '« 🔗 in bio » shows as soon as the automation has put the link, without waiting for the stats read.',
        'More reliable link in bio: address read without the last-touch dot hiding it, longer wait for saving, « Edit profile » button found even when the AssistiveTouch bubble hides it.',
      ],
    },
  },
  {
    id: '2026-12-12b',
    date: '2026-12-12',
    title: { fr: 'iRemoTech : lien en bio automatique', en: 'iRemoTech: automatic link in bio' },
    items: {
      fr: [
        'Setup compte : nouvelle case « 🔗 Lien en bio ». Le lien CTA de chaque compte est ajouté dans les liens de son profil Instagram, puis vérifié. Rien n’est fait si le lien y est déjà.',
        'Suivi des comptes : bouton « 🔗 Lien en bio » sur la fiche d’un compte et sur les comptes cochés, lancé tout de suite.',
        'Option « Remplacer un autre lien déjà en bio » pour changer un ancien lien.',
        'Correction : la page « Edit profile » n’était pas trouvée sur un profil avec un lien en bio.',
      ],
      en: [
        'Account setup: new « 🔗 Link in bio » box. Each account’s CTA link is added to its Instagram profile links, then checked. Nothing is done if the link is already there.',
        'Account tracking: « 🔗 Link in bio » button on an account’s card and on ticked accounts, started right away.',
        'Option « Replace another link already in bio » to change an old link.',
        'Fix: the « Edit profile » page was not found on a profile with a link in bio.',
      ],
    },
  },
  {
    id: '2026-12-12',
    date: '2026-12-12',
    title: { fr: 'Liens CTA : un domaine par groupe d’iPhones', en: 'CTA links: one domain per iPhone group' },
    items: {
      fr: ['Story CTA : un champ de domaine par groupe d’iPhones (une modèle). Deux modèles du même marché ont chacune leurs liens automatiques. Ordre : domaine de l’iPhone, puis du groupe, puis du marché, puis le domaine par défaut. Les routines et les presets en tiennent compte.'],
      en: ['Story CTA: one domain field per iPhone group (one model). Two models on the same market each get their own automatic links. Order: the iPhone’s domain, then the group’s, then the market’s, then the default domain. Routines and presets use it too.'],
    },
  },
  {
    id: '2026-12-11',
    date: '2026-12-11',
    title: { fr: 'Serveur iRemoTech : jamais une vidéo d’un autre dossier', en: 'iRemoTech server: never a video from another folder' },
    items: {
      fr: ['Quand une vidéo prévue a disparu de la Banque, le serveur la remplace seulement par une vidéo du MÊME dossier ; s’il ne peut pas savoir lequel, le post est sauté au lieu de prendre une vidéo ailleurs.'],
      en: ['When a planned video has vanished from the Bank, the server only replaces it with a video from the SAME folder; if it cannot tell which one, the post is skipped instead of taking a video from elsewhere.'],
    },
  },
  {
    id: '2026-12-10',
    date: '2026-12-10',
    title: { fr: 'iRemoTech : 2 modèles sur le même marché', en: 'iRemoTech: 2 models on the same market' },
    items: {
      fr: [
        'Presets : nouveau choix « Un dossier par groupe d’iPhones ». Chaque groupe (ex. une modèle) prend les vidéos de son propre dossier de la Banque, même si les iPhones sont sur le même marché. Un dossier vide ne bloque que ses iPhones.',
        'Un preset avec un seul dossier prévient quand ses iPhones sont dans plusieurs groupes (ils recevraient tous les mêmes vidéos).',
        'Suivi des comptes : filtre « Groupe » et regroupement par groupe d’iPhones, en plus des iPhones et des marchés.',
        'Changer le groupe d’un iPhone ne lui fait plus perdre le marché deviné d’après l’ancien nom du groupe.',
      ],
      en: [
        'Presets: new “One folder per iPhone group” option. Each group (e.g. a model) takes videos from its own Bank folder, even when the iPhones are on the same market. An empty folder only blocks its own iPhones.',
        'A single-folder preset warns when its iPhones are in several groups (they would all get the same videos).',
        'Account tracking: “Group” filter and grouping by iPhone group, besides iPhones and markets.',
        'Changing an iPhone’s group no longer loses the market guessed from the old group name.',
      ],
    },
  },
  {
    id: '2026-12-08b',
    date: '2026-12-08',
    title: { fr: 'iRemoTech : mode avion coupé même sans réseau', en: 'iRemoTech: airplane mode turned off even without network' },
    items: {
      fr: [
        'Un iPhone resté en mode avion était abandonné (« à couper à la main ») : le raccourci iOS qui coupe le mode avion et ouvre les Réglages a besoin du réseau, donc il n’arrivait plus à l’iPhone.',
        'Désormais ScaleFlow le coupe aussi au doigt : Centre de contrôle (bouton avion repéré à sa couleur orange), puis Réglages ouverts depuis leur icône, avec un 2e essai complet avant d’abandonner l’iPhone.',
      ],
      en: [
        'An iPhone left in airplane mode was given up (“turn off by hand”): the iOS shortcut that turns airplane mode off and opens Settings needs the network, so it no longer reached the iPhone.',
        'ScaleFlow now also turns it off by touch: Control Center (airplane button found by its orange colour), then Settings opened from their icon, with a 2nd full try before giving up on the iPhone.',
      ],
    },
  },
  {
    id: '2026-12-08a',
    date: '2026-12-08',
    title: { fr: 'Copier le lien d’un compte en un clic', en: 'Copy an account link in one click' },
    items: {
      fr: [
        'Une petite icône à côté de chaque compte (Suivi des comptes, vue Reels, Comptes Instagram) et un bouton « Copier le lien » sur la fiche du compte : le lien du profil Instagram est copié tout de suite.',
      ],
      en: [
        'A small icon next to each account (Account tracking, Reels view, Instagram accounts) and a “Copy link” button on the account sheet: the Instagram profile link is copied right away.',
      ],
    },
  },
  {
    id: '2026-12-07g',
    date: '2026-12-07',
    title: { fr: 'Suivi des comptes : choix de l’API des stats', en: 'Account tracking: choice of stats API' },
    items: {
      fr: [
        'Nouveau menu « Stats : HikerAPI / Trendlytic (test) » dans Suivi des comptes : « Relire les stats » utilise l’API choisie sur ce PC.',
        'Avec Trendlytic, seuls les comptes affichés par les filtres sont relus (environ 1 min pour 2 comptes, 2 jetons par compte). Les lectures automatiques et le scan du serveur restent sur HikerAPI.',
      ],
      en: [
        'New “Stats: HikerAPI / Trendlytic (test)” menu in Account tracking: “Re-read stats” uses the API chosen on this PC.',
        'With Trendlytic, only the accounts shown by the filters are re-read (about 1 min for 2 accounts, 2 tokens per account). Automatic reads and the server scan stay on HikerAPI.',
      ],
    },
  },
  {
    id: '2026-12-07f',
    date: '2026-12-07',
    title: { fr: 'Références : les posts Instagram en photos', en: 'References: Instagram posts as photos' },
    items: {
      fr: [
        'Les liens de posts Instagram de la page Références s’affichent maintenant en photos, avec un badge pour les carrousels et les Reels.',
        'Un clic ouvre la visionneuse : toutes les photos du carrousel, flèches ou clavier, et « Ouvrir sur Instagram ». Les autres liens (Pinterest, Drive…) restent dans la liste. Rien n’est rangé dans la Banque.',
      ],
      en: [
        'Instagram post links on the References page now show as photos, with a badge for carousels and Reels.',
        'A click opens the viewer: every photo of the carousel, arrows or keyboard, and “Open on Instagram”. Other links (Pinterest, Drive…) stay in the list. Nothing is stored in the Bank.',
      ],
    },
  },
  {
    id: '2026-12-07e',
    date: '2026-12-07',
    title: { fr: 'Genjutsu : liens TikTok', en: 'Genjutsu: TikTok links' },
    items: {
      fr: [
        'Les liens de vidéos TikTok se collent comme des liens de Reels : lien complet (tiktok.com/@compte/video/…), lien court (vm.tiktok.com/…) ou lien « Partager ».',
        'La vidéo est reprise sans filigrane, le nom du compte s’affiche sur la carte, et le rendu se lance comme pour un Reel. Un diaporama de photos TikTok est refusé (pas de vidéo).',
      ],
      en: [
        'TikTok video links can be pasted like Reel links: full link (tiktok.com/@account/video/…), short link (vm.tiktok.com/…) or “Share” link.',
        'The video is fetched without watermark, the account name shows on the card, and the render starts like for a Reel. A TikTok photo slideshow is refused (no video).',
      ],
    },
  },
  {
    id: '2026-12-07d',
    date: '2026-12-07',
    title: { fr: 'ScaleFlow plus léger : moins de plantages et de « la page ne répond pas »', en: 'Lighter ScaleFlow: fewer crashes and “page unresponsive”' },
    items: {
      fr: [
        'Pendant une automatisation iRemoTech, chaque ligne du journal de chaque iPhone redessinait tout l’espace, même caché derrière une autre page : le navigateur saturait. Le journal s’affiche maintenant par paquets.',
        'Les relectures automatiques (comptes, stats, résultats, page Serveur) ne refont plus rien quand rien n’a changé, et s’arrêtent quand iRemoTech n’est pas à l’écran.',
        'Lecture de l’écran des iPhones bien plus légère pour le navigateur, page Comptes Instagram ~20× plus rapide, Genjutsu n’affiche plus 500 vidéos d’un coup.',
        'Pense à recharger ScaleFlow sur chaque PC quand aucune automatisation ne tourne.',
      ],
      en: [
        'During an iRemoTech automation, every log line from every iPhone redrew the whole space, even when hidden behind another page: the browser got overloaded. The log now updates in batches.',
        'Automatic refreshes (accounts, stats, results, Server page) no longer redo anything when nothing changed, and pause when iRemoTech isn’t on screen.',
        'Reading the iPhones’ screens is much lighter for the browser, the Instagram accounts page is ~20× faster, Genjutsu no longer shows 500 videos at once.',
        'Remember to reload ScaleFlow on every PC when no automation is running.',
      ],
    },
  },
  {
    id: '2026-12-07c',
    date: '2026-12-07',
    title: { fr: 'Un lien par page + Références sans modèle', en: 'One link per page + References without a model' },
    items: {
      fr: [
        'Chaque page a maintenant son propre lien dans la barre d’adresse : copie-le pour l’envoyer ou le mettre en favori, il rouvre directement la bonne page. Les boutons Précédent / Suivant du navigateur passent d’une page à l’autre.',
        'La page Références s’ouvre sur « Aucune (général) » : les comptes Instagram exemples et les liens photos s’ajoutent sans choisir de modèle. Le menu « Modèle » reste là pour ranger des références propres à une modèle.',
      ],
      en: [
        'Every page now has its own link in the address bar: copy it to share or bookmark it, it reopens the right page directly. The browser’s Back / Forward buttons move between pages.',
        'The References page opens on “None (general)”: example Instagram accounts and photo links can be added without picking a model. The “Model” menu is still there for references specific to one model.',
      ],
    },
  },
  {
    id: '2026-12-07b',
    date: '2026-12-07',
    title: { fr: 'iRemoTech : plus de post sur le mauvais compte', en: 'iRemoTech: no more posts on the wrong account' },
    items: {
      fr: [
        'Deux comptes d’un même iPhone dont le nom ne diffère que d’un chiffre (ex. « modele.fr1 » et « modele.fr2 ») étaient pris pour le même : la bascule vers l’un était « confirmée » sur l’autre, et son post partait sur le mauvais compte (deux Reels par passage sur l’un, aucun sur l’autre).',
        'Désormais deux noms qui ne diffèrent que par leurs chiffres ne sont jamais confondus, et dans la liste des comptes c’est la ligne la plus proche du nom visé qui est choisie. Si le compte n’est pas trouvé, rien n’est publié.',
      ],
      en: [
        'Two accounts on the same iPhone whose names only differ by a digit (e.g. “model.fr1” and “model.fr2”) were taken for the same one: switching to one was “confirmed” on the other, and its post went to the wrong account (two Reels per run on one, none on the other).',
        'Now two names that only differ by their digits are never mixed up, and in the account list the row closest to the target name is picked. If the account isn’t found, nothing is posted.',
      ],
    },
  },
  {
    id: '2026-12-07a',
    date: '2026-12-07',
    title: { fr: 'Nouvelle page « Références »', en: 'New “References” page' },
    items: {
      fr: [
        'Nouvelle page « Références » dans le menu (à côté de la Banque) : pour chaque modèle, ses comptes Instagram exemples et ses liens photos de référence.',
        'Les comptes s’ouvrent d’un clic sur Instagram ; les liens (Instagram, Pinterest, Drive…) restent des liens, rien n’est téléchargé dans la Banque. Boutons pour copier la liste.',
        'Partagée avec toute l’équipe, VA création compris.',
      ],
      en: [
        'New “References” page in the menu (next to the Library): for each model, her example Instagram accounts and reference photo links.',
        'Accounts open on Instagram in one click; links (Instagram, Pinterest, Drive…) stay links, nothing is downloaded into the Library. Buttons to copy the list.',
        'Shared with the whole team, Content VAs included.',
      ],
    },
  },
  {
    id: '2026-12-06f',
    date: '2026-12-06',
    title: { fr: 'Banque : modèle « 🌍 Universelle »', en: 'Library: “🌍 Universal” model' },
    items: {
      fr: [
        'Nouveau choix de marché pour une modèle : « 🌍 Universelle », pour une modèle qui n’est sur aucun marché en particulier.',
        'Elle a son groupe en tête du menu des modèles et reste visible quel que soit le marché filtré (France, USA ou Allemagne).',
      ],
      en: [
        'New market choice for a model: “🌍 Universal”, for a model that isn’t on any market in particular.',
        'She has her own group at the top of the models menu and stays visible whatever market is filtered (France, USA or Germany).',
      ],
    },
  },
  {
    id: '2026-12-06e',
    date: '2026-12-06',
    title: { fr: '« Voir l’appli comme… » un autre rôle', en: '“View the app as…” another role' },
    items: {
      fr: [
        'Réglages › Équipe : « Voir l’appli comme… » affiche ScaleFlow exactement comme un Admin, un Membre, un VA création, une Lecture seule ou un client sans accès Blowsome le voit.',
        'Un bandeau en bas permet de changer de rôle ou de quitter l’aperçu. Rien n’est modifié pour l’équipe, et une automatisation en cours sur ce PC continue.',
      ],
      en: [
        'Settings › Team: “View the app as…” shows ScaleFlow exactly as an Admin, a Member, a Content VA, a Read-only member or a client without Blowsome access sees it.',
        'A bar at the bottom lets you switch role or exit the preview. Nothing changes for the team, and an automation running on this PC keeps going.',
      ],
    },
  },
  {
    id: '2026-12-06d',
    date: '2026-12-06',
    title: { fr: 'Genjutsu : les bonnes modèles', en: 'Genjutsu: the right models' },
    items: {
      fr: [
        'Les modèles viennent du compte Higgsfield qui porte le rangement de l’équipe (modèles rangées, supprimées, utilisées dans les rendus) — plus du premier compte de la liste, qui n’était pas forcément le bon.',
        'Nouveau menu « Modèles : … » en haut de l’étape 1 pour choisir le compte à la main ; le choix est gardé pour toute l’équipe.',
      ],
      en: [
        'Models now come from the Higgsfield account that holds the team’s layout (grouped, deleted and used models) — no longer the first account in the list, which wasn’t always the right one.',
        'New “Models: …” menu at the top of step 1 to pick the account by hand; the choice is kept for the whole team.',
      ],
    },
  },
  {
    id: '2026-12-06c',
    date: '2026-12-06',
    title: { fr: 'Rôle « VA création » + Genjutsu sur le compte 1', en: '“Content VA” role + Genjutsu on account 1' },
    items: {
      fr: [
        'Nouveau rôle « VA création » (Réglages › Équipe) : la personne ne voit que la Banque et Genjutsu — ni les téléphones, ni iRemoTech, ni les crédits, ni les réglages de l’agence.',
        'Dans Genjutsu, un VA création lance et range des vidéos et crée des modèles, mais n’ajoute, ne reconnecte et ne supprime aucun compte Higgsfield ni aucune modèle.',
        'Genjutsu : les modèles viennent de nouveau du compte 1 (tous les comptes ont les mêmes) ; si le compte 1 est à reconnecter, celles du compte suivant sont prises et l’app le dit.',
      ],
      en: [
        'New “Content VA” role (Settings › Team): the person only sees the Library and Genjutsu — no phones, no iRemoTech, no credits, no agency settings.',
        'In Genjutsu, a Content VA launches and saves videos and creates models, but never adds, reconnects or removes a Higgsfield account or a model.',
        'Genjutsu: models come from account 1 again (every account has the same ones); if account 1 needs reconnecting, the next account’s are used and the app says so.',
      ],
    },
  },
  {
    id: '2026-12-06b',
    date: '2026-12-06',
    title: { fr: 'Presets : Trials des meilleures vidéos', en: 'Presets: Trials of the best videos' },
    items: {
      fr: [
        'Nouveau type de preset « 🧪 Trials des meilleures vidéos » : aucun dossier à choisir, chaque compte reposte en Reel d’essai ses propres Reels les plus vus (sa meilleure vidéo, ou ses 2 ou 3 meilleures), avec un nombre de vues minimum.',
        'Au lancement, ScaleFlow prépare les copies des vidéos (la page doit rester ouverte pendant la préparation), puis le serveur les poste à l’heure prévue, PC éteint.',
        'Un compte sans vidéo au niveau demandé, ou sans copie prête, est laissé de côté et le journal le dit.',
      ],
      en: [
        'New preset type “🧪 Trials of the best videos”: no folder to pick, each account reposts its own most-viewed Reels as Trial Reels (its best video, or its 2 or 3 best), with a minimum number of views.',
        'At launch, ScaleFlow prepares the copies of the videos (the page must stay open during preparation), then the server posts them at the scheduled time, PC off.',
        'An account with no video at the requested level, or with no copy ready, is left aside and the log says so.',
      ],
    },
  },
  {
    id: '2026-12-06a',
    date: '2026-12-06',
    title: { fr: 'Presets : « sauf les comptes de moins de 24 h » bien visible', en: 'Presets: “except accounts less than 24 h old” clearly shown' },
    items: {
      fr: [
        'Dans un preset, la règle « 🆕 Sauf les comptes de moins de 24 h » est affichée en clair (toujours appliquée), avec le nombre de comptes laissés de côté aujourd’hui.',
        'La règle couvre aussi un iPhone tout neuf : ses comptes ne reçoivent rien pendant leurs premières 24 heures. Elle s’applique à toutes les routines du serveur.',
        'Le journal de la session dit quels comptes ont été laissés de côté parce qu’ils sont trop récents.',
      ],
      en: [
        'In a preset, the rule “🆕 Except accounts less than 24 h old” is shown in plain sight (always applied), with the number of accounts left aside today.',
        'The rule also covers a brand-new iPhone: its accounts get nothing during their first 24 hours. It applies to every server routine.',
        'The session log says which accounts were left aside because they are too recent.',
      ],
    },
  },
  {
    id: '2026-12-05j',
    date: '2026-12-05',
    title: { fr: 'iRemoTech : la page Presets', en: 'iRemoTech: the Presets page' },
    items: {
      fr: [
        'Nouvelle page « Presets » (menu iRemoTech, sous Posting) : garde une façon de poster une fois pour toutes — quels iPhones (tous, un groupe ou un marché), quel dossier de la Banque, quel marché, combien de posts par compte et à quel rythme (une fois, toutes les X heures N fois, ou tous les jours).',
        '« ▶ Lancer » : le preset part sur le serveur, PC éteint. Les iPhones du groupe sont retrouvés au moment du lancement, et les comptes ajoutés depuis moins de 24 h ne reçoivent rien.',
        'Les presets sont partagés avec toute l’équipe ; on peut les modifier, les dupliquer ou les supprimer.',
        'Changement de compte : sur la nouvelle mise en page du profil Instagram, le nom du compte est sous la barre du haut — ScaleFlow tape maintenant au bon endroit.',
      ],
      en: [
        'New “Presets” page (iRemoTech menu, under Posting): save a way of posting once and for all — which iPhones (all, a group or a market), which Bank folder, which market, how many posts per account and how often (once, every X hours N times, or every day).',
        '“▶ Launch”: the preset runs on the server, PC off. The group’s iPhones are looked up at launch time, and accounts added less than 24 h ago get nothing.',
        'Presets are shared with the whole team; you can edit, duplicate or delete them.',
        'Account switching: on Instagram’s new profile layout the account name sits below the top bar — ScaleFlow now taps the right place.',
      ],
    },
  },
  {
    id: '2026-12-05i',
    date: '2026-12-05',
    title: { fr: 'iRemoTech : jamais un compte non sélectionné, mode avion fiabilisé', en: 'iRemoTech: never an unselected account, more reliable airplane mode' },
    items: {
      fr: [
        'Un compte prévu qui n’est plus sur l’iPhone est simplement ignoré : ScaleFlow ne poste plus sur un autre compte à sa place.',
        'Routines « tous les comptes » : un compte ajouté sur l’iPhone depuis moins de 24 h ne reçoit rien.',
        'Un compte ajouté en journée et lu par « Détecter » n’est plus retiré par la mise à jour automatique de la liste.',
        'Mode avion par les Réglages : l’interrupteur est maintenant lu correctement (un mode avion allumé pouvait être pris pour coupé), et rien n’est tapé si les Réglages ne se sont pas ouverts.',
        'Un nom de compte lu à moitié à l’écran n’entre plus dans la liste (son lien de Story aurait été faux).',
      ],
      en: [
        'A planned account that is no longer on the iPhone is simply skipped: ScaleFlow no longer posts on another account instead.',
        '“All accounts” routines: an account added to the iPhone less than 24 h ago gets nothing.',
        'An account added during the day and read by “Detect” is no longer removed by the automatic list update.',
        'Airplane mode through Settings: the switch is now read correctly (airplane mode left on could be taken for off), and nothing is tapped if Settings did not open.',
        'A half-read account name no longer enters the list (its Story link would have been wrong).',
      ],
    },
  },
  {
    id: '2026-12-05h',
    date: '2026-12-05',
    title: { fr: 'Routines : les séries terminées disparaissent', en: 'Routines: finished series disappear' },
    items: {
      fr: [
        'Une série (« toutes les 3 h, 5 fois ») dont le dernier passage est parti ne reste plus dans la liste des routines. Une ligne discrète « ✓ N série(s) terminée(s) · Afficher » permet de la revoir (détails, passages, journal).',
      ],
      en: [
        'A series (“every 3 h, 5 times”) whose last run has started no longer stays in the routines list. A discreet “✓ N finished series · Show” line lets you see it again (details, runs, log).',
      ],
    },
  },
  {
    id: '2026-12-05g',
    date: '2026-12-05',
    title: { fr: 'iRemoTech : Instagram plus installé sur un iPhone', en: 'iRemoTech: Instagram no longer installed on an iPhone' },
    items: {
      fr: [
        'Quand iOS a retiré l’app Instagram d’un iPhone (mémoire presque pleine : alerte « Download Instagram Using Cellular Data? » ou icône « Waiting… »), l’iPhone est arrêté avec une alerte rouge qui dit quoi faire, au lieu de rater chaque compte.',
        'ScaleFlow ne prend plus l’écran d’accueil de l’iPhone pour Instagram : plus aucun tap ne tombe sur Apple Music, l’écran des widgets, Plans ou Temps d’écran.',
      ],
      en: [
        'When iOS removed the Instagram app from an iPhone (storage almost full: “Download Instagram Using Cellular Data?” alert or “Waiting…” icon), the iPhone is stopped with a red alert saying what to do, instead of failing every account.',
        'ScaleFlow no longer mistakes the iPhone’s home screen for Instagram: no more taps landing on Apple Music, the widgets screen, Maps or Screen Time.',
      ],
    },
  },
  {
    id: '2026-12-05f',
    date: '2026-12-05',
    title: { fr: 'Routines : toujours les vrais comptes des iPhones', en: 'Routines: always the iPhones’ real accounts' },
    items: {
      fr: [
        'Une routine créée avec des comptes cochés poste maintenant sur les comptes qui sont VRAIMENT sur l’iPhone au moment du passage : un compte remplacé depuis est remplacé par un compte de l’iPhone qui n’est pas dans la routine, au lieu d’être « introuvable ».',
        'Avant chaque passage, le serveur recale la liste des comptes sur la dernière lecture d’iRemoTech (comptes partis retirés, nouveaux ajoutés) et l’enregistre pour toute l’équipe.',
        'La fiche d’une routine montre les comptes qui ne sont plus sur l’iPhone et par quoi ils sont remplacés.',
        'Un onglet resté ouvert longtemps ne peut plus remettre une vieille liste des comptes dans ScaleFlow.',
      ],
      en: [
        'A routine created with picked accounts now posts on the accounts REALLY on the iPhone at run time: an account replaced since then is swapped for an iPhone account that isn’t in the routine, instead of being “not found”.',
        'Before every run, the server aligns the account list on iRemoTech’s latest reading (accounts gone removed, new ones added) and saves it for the whole team.',
        'A routine’s details show the accounts no longer on the iPhone and what replaces them.',
        'A tab left open for a long time can no longer bring an old account list back into ScaleFlow.',
      ],
    },
  },
  {
    id: '2026-12-05e',
    date: '2026-12-05',
    title: { fr: 'Le journal de chaque routine', en: 'The log of every routine' },
    items: {
      fr: [
        'Serveur › Routines › Détails : les derniers passages de la routine, avec l’heure, l’état, les réussis / prévus et les principales raisons des ratés.',
        'Bouton « Journal » sur chaque passage : les lignes d’erreur avec le compte concerné, et « 📋 Copier le diagnostic » pour l’envoyer à Claude ou à l’équipe.',
      ],
      en: [
        'Server › Routines › Details: the routine’s latest runs, with time, state, successes / planned and the main failure reasons.',
        '“Log” button on every run: the error lines with the account involved, and “📋 Copy the diagnostic” to send it to Claude or the team.',
      ],
    },
  },
  {
    id: '2026-12-05d',
    date: '2026-12-05',
    title: { fr: 'Plus de posts ignorés à cause d’une liste de comptes périmée', en: 'No more posts skipped because of an outdated account list' },
    items: {
      fr: [
        'Quand un compte prévu n’est plus sur l’iPhone (remplacé ou renommé), la session poste maintenant sur un compte de cet iPhone qui n’avait rien de prévu, au lieu d’ignorer le post. Pour une Story, le lien automatique suit le nouveau compte ; un lien écrit à la main n’est jamais repris pour un autre compte.',
        'Story CTA : quand Instagram refuse le sticker lien sur un compte (« isn’t eligible to add links »), la raison est écrite en clair dans les résultats et ScaleFlow ne refait plus un 2e essai inutile.',
      ],
      en: [
        'When a planned account is no longer on the iPhone (replaced or renamed), the session now posts on an account of that iPhone that had nothing planned, instead of skipping the post. For a Story, the automatic link follows the new account; a link written by hand is never reused for another account.',
        'Story CTA: when Instagram refuses the link sticker on an account (“isn’t eligible to add links”), the reason is shown clearly in the results and ScaleFlow no longer makes a pointless second attempt.',
      ],
    },
  },
  {
    id: '2026-12-05c',
    date: '2026-12-05',
    title: { fr: 'Plus jamais d’iPhone bloqué en mode avion', en: 'No more iPhones stuck in airplane mode' },
    items: {
      fr: [
        'Après chaque changement d’IP, ScaleFlow vérifie que l’iPhone a bien retrouvé le réseau. S’il est resté en mode avion, il le coupe par Réglages › Mode avion (interrupteur vérifié). Avant, le repli tapait deux fois à l’aveugle dans le Centre de contrôle et pouvait laisser l’iPhone hors ligne : tous les comptes suivants rataient leur Story.',
        'Quand le raccourci iOS d’iRemoTech ne marche pas, le changement d’IP passe par les Réglages (allumé puis éteint, vérifiés) avant le Centre de contrôle.',
        'Au début de chaque session, un iPhone trouvé en mode avion est remis en ligne ; s’il ne peut pas l’être, il est sauté avec une alerte rouge claire. Même chose pour un Instagram affiché « Waiting… » (mise à jour App Store en attente).',
      ],
      en: [
        'After every IP change, ScaleFlow checks the iPhone got its network back. If it stayed in airplane mode, it turns it off through Settings › Airplane Mode (switch checked). Before, the fallback tapped twice blindly in Control Center and could leave the iPhone offline: every following account failed its Story.',
        'When iRemoTech’s iOS shortcut doesn’t work, the IP change goes through Settings (on then off, both checked) before Control Center.',
        'At the start of every session, an iPhone found in airplane mode is put back online; if it can’t be, it’s skipped with a clear red alert. Same for Instagram showing “Waiting…” (pending App Store update).',
      ],
    },
  },
  {
    id: '2026-12-05b',
    date: '2026-12-05',
    title: { fr: 'Liste des comptes automatique + diagnostic des sessions', en: 'Automatic account list + session diagnostic' },
    items: {
      fr: [
        'La liste des comptes suit maintenant toute seule la dernière lecture d’iRemoTech : un compte qui n’est plus sur son iPhone est retiré, un nouveau compte est ajouté et ses stats sont lues. Le bandeau ne reste que si un compte « parti » a été revu à l’écran depuis.',
        'Page Serveur : bouton « 📋 Copier le diagnostic » sur chaque session — bilan, ratés par iPhone, raisons et lignes d’erreur du journal, à coller à Claude ou à l’équipe.',
      ],
      en: [
        'The account list now follows iRemoTech’s latest reading by itself: an account no longer on its iPhone is removed, a new account is added and its stats are read. The banner only stays if a “gone” account was seen on screen since.',
        'Server page: “📋 Copy the diagnostic” button on every session — summary, failures per iPhone, reasons and error lines from the log, to paste to Claude or the team.',
      ],
    },
  },
  {
    id: '2026-12-05a',
    date: '2026-12-05',
    title: { fr: 'Liste des comptes remise à jour en un clic', en: 'Account list updated in one click' },
    items: {
      fr: [
        'Suivi des comptes : quand la liste des comptes de ScaleFlow ne correspond plus à ce qu’iRemoTech a lu sur les iPhones, un bandeau le dit (comptes partis, nouveaux comptes pas encore suivis, détail par iPhone).',
        '« Mettre à jour » recale la liste sur la dernière lecture d’iRemoTech pour toute l’équipe, et les stats des nouveaux comptes sont lues tout de suite.',
      ],
      en: [
        'Account tracking: when ScaleFlow’s account list no longer matches what iRemoTech read on the iPhones, a banner says so (accounts gone, new accounts not tracked yet, detail per iPhone).',
        '“Update” matches the list to iRemoTech’s latest reading for the whole team, and the new accounts’ stats are read right away.',
      ],
    },
  },
  {
    id: '2026-12-04k',
    date: '2026-12-04',
    title: { fr: 'Winners : seulement à 50 000 vues, case à cocher', en: 'Winners: only at 50,000 views, opt-in' },
    items: {
      fr: [
        'Posting Reels : « 🔁 Reposter les winners en premier » est maintenant une carte bien visible, DÉSACTIVÉE par défaut. Rien n’est reposté tant que personne ne l’a cochée.',
        'Seul un Reel à 50 000 vues ou plus devient le winner d’un compte. Sans winner à 50 000 vues, le compte poste normalement.',
        'Avec des comptes cochés, la carte dit lesquels ont un winner.',
      ],
      en: [
        'Reels posting: “🔁 Repost winners first” is now a clearly visible card, OFF by default. Nothing is reposted until someone ticks it.',
        'Only a Reel with 50,000 views or more becomes an account’s winner. Without a winner at 50,000 views, the account posts normally.',
        'With accounts ticked, the card says which ones have a winner.',
      ],
    },
  },
  {
    id: '2026-12-04j',
    date: '2026-12-04',
    title: { fr: 'Les winners repostés chaque jour', en: 'Winners reposted every day' },
    items: {
      fr: [
        'Posting Reels : case « 🔁 Reposter les winners chaque jour ». Un Reel qui fait au moins 3 fois les vues habituelles du compte (et 2 000 vues minimum) devient son winner : le premier post du jour de ce compte est une copie spoofée de ce Reel, avant les autres vidéos.',
        'Ça marche sur ce PC, sur le serveur et dans les routines. Chaque repost est jugé 24 h plus tard ; après 2 reposts de suite sans résultat, le winner est arrêté tout seul.',
        'Suivi des comptes : la fiche du compte montre son winner, ses reposts (✓ / ✗) et un bouton « Arrêter les reposts » ; la vue Reels marque les Reels repostés.',
      ],
      en: [
        'Reels posting: “🔁 Repost winners every day” option. A Reel that gets at least 3 times the account’s usual views (and at least 2,000 views) becomes its winner: the account’s first post of the day is a spoofed copy of that Reel, before the other videos.',
        'It works on this PC, on the server and in routines. Each repost is judged 24 h later; after 2 reposts in a row without results, the winner stops by itself.',
        'Account tracking: the account sheet shows its winner, its reposts (✓ / ✗) and a “Stop the reposts” button; the Reels view marks reposted Reels.',
      ],
    },
  },
  {
    id: '2026-12-04i',
    date: '2026-12-04',
    title: { fr: 'Le détail de chaque routine', en: 'The detail of every routine' },
    items: {
      fr: [
        'Serveur › Routines : clique une routine (ou « Détails ») pour voir son marché, son dossier de la Banque, ses comptes iPhone par iPhone, son rythme ou la liste de ses passages, et ses réglages.',
        'Le dossier indique combien de médias jamais publiés il reste, et pour combien de passages ça suffit.',
        'Quand une routine prend « tous les comptes » d’un iPhone, la fiche montre les comptes qu’il a aujourd’hui.',
      ],
      en: [
        'Server › Routines: click a routine (or “Details”) to see its market, its Bank folder, its accounts iPhone by iPhone, its schedule or the list of its runs, and its settings.',
        'The folder shows how many never-published media are left, and how many runs that covers.',
        'When a routine takes “all accounts” of an iPhone, the sheet shows the accounts it has today.',
      ],
    },
  },
  {
    id: '2026-12-04h',
    date: '2026-12-04',
    title: { fr: 'Poster toutes les X heures, N fois', en: 'Post every X hours, N times' },
    items: {
      fr: [
        '« Quand et où ? » : nouveau choix « Toutes les X heures (série) ». Tu donnes l’heure du premier passage, l’intervalle et le nombre de fois — par exemple à partir de 14 h, toutes les 3 h, 4 fois : 14 h, 17 h, 20 h, 23 h. La série tourne sur le serveur et s’arrête toute seule après le dernier passage.',
        'La liste exacte des passages s’affiche avant de créer la série, et la page Serveur dit quand elle est terminée.',
        '« Reposter en Trial » : la description et le lieu suivent maintenant le marché de chaque compte (celui de son iPhone), et plus le marché choisi dans l’écran Posting.',
      ],
      en: [
        '“When and where?”: new “Every X hours (series)” choice. You give the time of the first run, the interval and the number of times — for example from 2 pm, every 3 hours, 4 times: 2 pm, 5 pm, 8 pm, 11 pm. The series runs on the server and stops on its own after the last run.',
        'The exact list of runs is shown before you create the series, and the Server page says when it is finished.',
        '“Repost as Trial”: the caption and the location now follow each account’s market (its iPhone’s), no longer the market chosen on the Posting screen.',
      ],
    },
  },
  {
    id: '2026-12-04g',
    date: '2026-12-04',
    title: { fr: 'Reposter en Trial : plus de blocage « pas professionnel »', en: 'Repost as Trial: no more “not professional” block' },
    items: {
      fr: [
        '« Reposter en Trial » ne bloque plus sur « ce compte n’est pas professionnel » : le bouton lance directement. Si l’option Trial n’est pas proposée sur un compte, rien n’est publié dessus.',
        'Le badge « PAS PRO » disparaît : il se trompait (le statut Instagram ne permet pas de dire qu’un compte n’est pas professionnel). Le badge « PRO » reste, pour les comptes vérifiés sur l’iPhone.',
      ],
      en: [
        '“Repost as Trial” no longer blocks on “this account is not professional”: the button launches directly. If the Trial option is not offered on an account, nothing is published on it.',
        'The “NOT PRO” badge is gone: it was wrong (the Instagram status cannot tell that an account is not professional). The “PRO” badge stays, for accounts verified on the iPhone.',
      ],
    },
  },
  {
    id: '2026-12-04f',
    date: '2026-12-04',
    title: { fr: 'Une mise à jour ne coupe plus une automatisation', en: 'An update no longer cuts an automation' },
    items: {
      fr: [
        'Quand ScaleFlow est mis à jour pendant qu’un onglet est ouvert, l’onglet ne se recharge plus tout seul si une automatisation y tourne : elle continue jusqu’au bout.',
        'La page demandée affiche « ScaleFlow a été mis à jour » avec un bouton pour recharger quand tu veux, au lieu d’une erreur.',
      ],
      en: [
        'When ScaleFlow is updated while a tab is open, the tab no longer reloads on its own if an automation is running in it: it carries on to the end.',
        'The requested page shows “ScaleFlow has been updated” with a button to reload whenever you want, instead of an error.',
      ],
    },
  },
  {
    id: '2026-12-04e',
    date: '2026-12-04',
    title: { fr: 'Passer un compte en pro d’un clic', en: 'Switch an account to pro in one click' },
    items: {
      fr: [
        'Suivi des comptes : clique sur un compte, puis « 💼 Passer en pro ». L’automatisation part tout de suite (sur ce PC, ou sur le serveur si c’est ton réglage) ; ni la photo ni la bio ne changent. Le bouton existe aussi pour les comptes cochés.',
        '« Reposter en Trial » : nouvelle case « Passer le compte en pro avant, s’il ne l’est pas ». Le compte passe d’abord en professionnel, puis le Reel est reposté en Reel d’essai.',
        'Si le passage en pro n’aboutit pas, rien n’est publié sur ce compte. Le passage en pro reste en bêta.',
      ],
      en: [
        'Account tracking: click an account, then “💼 Switch to pro”. The automation starts right away (on this PC, or on the server if that is your setting); neither the photo nor the bio changes. The button also exists for ticked accounts.',
        '“Repost as Trial”: new “Switch the account to pro first, if it isn’t” box. The account is switched to professional first, then the Reel is reposted as a Trial Reel.',
        'If the switch to pro does not complete, nothing is published on that account. The switch to pro is still in beta.',
      ],
    },
  },
  {
    id: '2026-12-04d',
    date: '2026-12-04',
    title: { fr: 'Reposter un Reel en Trial, en un bouton', en: 'Repost a Reel as Trial, in one button' },
    items: {
      fr: [
        'Suivi des comptes › Reels : chaque Reel a son bouton « 🧪 Reposter en Trial ». Tu choisis le nombre de trials, et le Reel est reposté sur son compte en Reel d’essai, avec une copie différente à chaque fois.',
        'Le posting part tout de suite, sur ce PC ou sur le serveur, avec la description et les options réglées dans le Posting. Tu peux aussi viser tous les comptes professionnels au lieu du seul compte du Reel.',
        'Sans compte professionnel, rien n’est publié (jamais un Reel normal à la place). L’option Trial reste en bêta.',
      ],
      en: [
        'Account tracking › Reels: every Reel has its “🧪 Repost as Trial” button. You choose the number of trials, and the Reel is reposted on its account as a Trial Reel, with a different copy each time.',
        'Posting starts right away, on this PC or on the server, with the caption and options set in Posting. You can also target all professional accounts instead of only the Reel’s account.',
        'Without a professional account nothing is published (never a normal Reel instead). The Trial option is still in beta.',
      ],
    },
  },
  {
    id: '2026-12-04c',
    date: '2026-12-04',
    title: { fr: 'Relancer un Reel gagnant en Reels d’essai', en: 'Relaunch a winning Reel as Trial Reels' },
    items: {
      fr: [
        'Suivi des comptes › Reels : bouton « 🧪 Trial » sur chaque Reel à 10 000 vues et plus. ScaleFlow reprend la vidéo, en fait une copie spoofée différente par publication et la range dans la Banque.',
        'Le Posting s’ouvre ensuite tout prêt : dossier des copies choisi, option « Reel d’essai (Trial) » cochée, comptes professionnels cochés (même marché, tous, ou le compte d’origine). Rien n’est publié tant que tu n’as pas lancé.',
        'L’option Trial reste en bêta : commence par quelques comptes.',
      ],
      en: [
        'Account tracking › Reels: “🧪 Trial” button on every Reel with 10,000 views or more. ScaleFlow takes the video, makes a different spoofed copy per post and stores it in the Bank.',
        'Posting then opens ready to go: copies folder selected, “Trial Reel” option ticked, professional accounts ticked (same market, all, or the original account). Nothing is published until you launch.',
        'The Trial option is still in beta: start with a few accounts.',
      ],
    },
  },
  {
    id: '2026-12-04b',
    date: '2026-12-04',
    title: { fr: 'Passer un compte en professionnel', en: 'Switch an account to professional' },
    items: {
      fr: [
        'Setup compte : nouvelle case « Compte professionnel » (bêta). ScaleFlow passe chaque compte coché en compte professionnel de type Creator, sur ce PC ou sur le serveur. Un compte déjà professionnel n’est pas touché.',
        'Le compte est marqué « PRO » dans le Suivi des comptes dès que la bascule est faite, sans attendre la prochaine lecture du statut Instagram.',
        'Bêta : le parcours n’a pas encore été rejoué sur un vrai iPhone. Commence par un ou deux comptes et regarde le journal.',
      ],
      en: [
        'Account setup: new “Professional account” box (beta). ScaleFlow switches every ticked account to a professional Creator account, on this PC or on the server. An account that is already professional is left untouched.',
        'The account is marked “PRO” in Account tracking as soon as the switch is done, without waiting for the next Instagram status read.',
        'Beta: the flow has not been replayed on a real iPhone yet. Start with one or two accounts and watch the log.',
      ],
    },
  },
  {
    id: '2026-12-04a',
    date: '2026-12-04',
    title: { fr: 'Story CTA, comptes disparus et comptes professionnels', en: 'Story CTAs, vanished accounts and professional accounts' },
    items: {
      fr: [
        'Story CTA : après le partage, Instagram reste ouvert le temps que la Story finisse de s’envoyer (plus longtemps pour une vidéo). La dernière Story d’un iPhone pouvait rester en attente sans jamais partir.',
        'Un compte qui n’est plus détecté sur son iPhone pendant 48 h est retiré tout seul de la liste des comptes, que l’automatisation tourne sur un PC ou sur le serveur. Un iPhone hors ligne ne perd aucun compte.',
        'Suivi des comptes : badge « PRO » ou « PAS PRO » sur chaque compte dont le statut a été lu, filtres « Professionnels » et « Non professionnels », colonne dans l’export, et cases à cocher d’un clic sur les écrans de lancement.',
      ],
      en: [
        'Story CTA: after sharing, Instagram stays open while the Story finishes uploading (longer for a video). The last Story of an iPhone could stay pending and never go out.',
        'An account that has not been detected on its iPhone for 48 h is removed from the account list on its own, whether the automation runs on a PC or on the server. An offline iPhone never loses an account.',
        'Account tracking: “PRO” or “NOT PRO” badge on every account whose status has been read, “Professional” and “Non-professional” filters, a column in the export, and one-click ticking on the launch screens.',
      ],
    },
  },
  {
    id: '2026-12-03e',
    date: '2026-12-03',
    title: { fr: 'Le détail de chaque post programmé', en: 'The detail of every scheduled post' },
    items: {
      fr: [
        'Serveur iRemoTech : ouvre une session pour voir chaque post prévu — iPhone, compte, média de la Banque (un clic l’ouvre), description, lieu ou lien CTA. La liste est déjà dépliée pour une session programmée.',
        'Une fois la session lancée, chaque ligne montre son état : publié, raté (avec la raison), à vérifier ou ignoré. Recherche par compte, iPhone ou média.',
        'Page « Programmé » de GeeLark : un clic sur une programmation montre ses comptes, sa description entière, ses crédits et qui l’a programmée.',
      ],
      en: [
        'iRemoTech server: open a session to see every planned post — iPhone, account, Bank media (one click opens it), caption, location or CTA link. The list is already unfolded for a scheduled session.',
        'Once the session has started, each line shows its state: published, failed (with the reason), to check or skipped. Search by account, iPhone or media.',
        'GeeLark “Scheduled” page: clicking a scheduled post shows its accounts, its full caption, its credits and who scheduled it.',
      ],
    },
  },
  {
    id: '2026-12-03d',
    date: '2026-12-03',
    title: { fr: 'Genjutsu : les liens « Partager » d’Instagram marchent', en: 'Genjutsu: Instagram “Share” links now work' },
    items: {
      fr: [
        'Tu peux coller un lien de partage (instagram.com/share/…) comme un lien de Reel : ScaleFlow retrouve tout seul le vrai Reel avant de prendre la vidéo.',
        'Si le lien est supprimé, expiré ou privé, le rendu le dit clairement au lieu de rester bloqué.',
      ],
      en: [
        'You can paste a share link (instagram.com/share/…) just like a Reel link: ScaleFlow finds the real Reel on its own before fetching the video.',
        'If the link is deleted, expired or private, the render says so clearly instead of hanging.',
      ],
    },
  },
  {
    id: '2026-12-03c',
    date: '2026-12-03',
    title: { fr: 'Posting iRemoTech : plus jamais une photo publiée à la place de la vidéo', en: 'iRemoTech posting: a photo is never published in place of the video again' },
    items: {
      fr: [
        'Reels : avant de choisir le média dans la galerie de l’iPhone, ScaleFlow vérifie que c’est bien une vidéo (sa durée est écrite sur la vignette). Avant, si la vidéo envoyée n’était pas encore arrivée, la photo restée en tête de la pellicule partait en Reel.',
        'Si la vidéo n’est pas encore là, ScaleFlow l’attend (3 relectures, environ 40 secondes). Si elle n’arrive pas, rien n’est publié et le journal le dit.',
        'Story CTA : même contrôle dans l’autre sens, une ancienne vidéo ne part pas en Story à la place de la photo envoyée.',
      ],
      en: [
        'Reels: before picking the media in the iPhone gallery, ScaleFlow checks that it really is a video (its duration is written on the thumbnail). Before, if the video that was sent had not arrived yet, the photo left at the top of the camera roll went out as a Reel.',
        'If the video is not there yet, ScaleFlow waits for it (3 re-reads, about 40 seconds). If it never arrives, nothing is published and the log says so.',
        'Story CTA: same check the other way round, an old video does not go out as a Story in place of the photo that was sent.',
      ],
    },
  },
  {
    id: '2026-12-03b',
    date: '2026-12-03',
    title: { fr: 'ScaleFlow sur téléphone : menu en bas, pages à la taille de l’écran', en: 'ScaleFlow on your phone: bottom menu, pages that fit the screen' },
    items: {
      fr: [
        'Sur téléphone, le menu s’ouvre en tiroir (bouton ☰) et une barre d’onglets en bas donne les 4 pages les plus utilisées de l’espace. La page prend toute la largeur.',
        'Suivi des comptes, Comptes Instagram et Téléphones GeeLark : une carte par compte, plus de tableau à faire défiler de côté. La fiche d’un compte s’ouvre en plein écran.',
        'Plus de zoom intempestif quand on touche un champ sur iPhone. Les fenêtres s’ouvrent en feuille du bas ; notifications et barre de lancement restent au-dessus des onglets.',
        'Filtres rangés sur deux colonnes ou sur une ligne qui défile au doigt, bandeaux de page réduits à leur titre.',
      ],
      en: [
        'On a phone, the menu opens as a drawer (☰ button) and a bottom tab bar gives the 4 most used pages of the space. The page takes the full width.',
        'Account tracking, Instagram accounts and GeeLark phones: one card per account, no more table to scroll sideways. An account sheet opens full screen.',
        'No more unwanted zoom when you tap a field on iPhone. Windows open as bottom sheets; notifications and the launch bar stay above the tabs.',
        'Filters laid out on two columns or on a row you swipe, page banners reduced to their title.',
      ],
    },
  },
  {
    id: '2026-12-03a',
    date: '2026-12-03',
    title: { fr: 'Statut Instagram : alerte seulement pour les comptes non recommandés', en: 'Instagram status: alert only for accounts that are not recommended' },
    items: {
      fr: [
        'L’alerte du Suivi des comptes ne se lève plus que si Instagram ne recommande plus le compte ou son contenu. Elle s’appelle « Non recommandé par Instagram ».',
        'Les autres indicateurs (contenu supprimé, fonctions bloquées, moins de 18 ans) restent lisibles dans la fiche du compte, sans alerte.',
      ],
      en: [
        'The alert in Account tracking is now raised only when Instagram no longer recommends the account or its content. It is called “Not recommended by Instagram”.',
        'The other indicators (removed content, blocked features, under 18) stay readable in the account sheet, with no alert.',
      ],
    },
  },
  {
    id: '2026-12-02j',
    date: '2026-12-02',
    title: { fr: 'Liens CTA : un domaine assigné à des iPhones', en: 'CTA links: a domain assigned to iPhones' },
    items: {
      fr: [
        'Story CTA : coche des iPhones, écris un domaine dans « iPhones cochés » : il leur est assigné et gardé pour toute l’équipe.',
        'Ordre pour chaque compte : lien écrit à la main, sinon domaine de son iPhone, sinon domaine de son marché, sinon « Autres marchés ».',
        'Champ vidé = ces iPhones reprennent le domaine de leur marché. Les routines Story sur serveur suivent la même règle.',
      ],
      en: [
        'Story CTA: check iPhones, type a domain in “Checked iPhones”: it is assigned to them and kept for the whole team.',
        'Order for each account: link typed by hand, otherwise its iPhone’s domain, otherwise its market’s domain, otherwise “Other markets”.',
        'Emptied field = these iPhones go back to their market’s domain. Server Story routines follow the same rule.',
      ],
    },
  },
  {
    id: '2026-12-02i',
    date: '2026-12-02',
    title: { fr: 'Liens CTA : un domaine par marché, enregistré une fois', en: 'CTA links: one domain per market, saved once' },
    items: {
      fr: [
        'Story CTA : un champ de domaine par marché (France, USA, Allemagne) et un champ « Autres marchés ». Tu les écris une fois, ils sont gardés pour toute l’équipe.',
        'Chaque compte prend tout seul le domaine de son marché (le sien, sinon celui de son iPhone) : plus besoin de retaper le domaine en changeant de marché.',
        'Les routines Story sur serveur suivent la même règle.',
      ],
      en: [
        'Story CTA: one domain field per market (France, USA, Germany) and an “Other markets” field. Type them once, they are kept for the whole team.',
        'Every account picks its market’s domain on its own (its own market, otherwise its iPhone’s): no more retyping the domain when switching market.',
        'Server Story routines follow the same rule.',
      ],
    },
  },
  {
    id: '2026-12-02h',
    date: '2026-12-02',
    title: { fr: 'Serveur : posts ignorés affichés, statuts arrêtés à 7 h', en: 'Server: skipped posts shown, statuses stop at 7 am' },
    items: {
      fr: [
        'Une session serveur dit maintenant combien de posts ont été ignorés parce que leur compte n’est plus sur l’iPhone (déconnecté, banni ou renommé), avec la liste de ces comptes et celle des comptes vus sur l’iPhone qui n’avaient rien de prévu.',
        'Les pastilles par iPhone d’une session comptent tous les posts, plus seulement le début du journal.',
        'Scan quotidien : plus aucune lecture de statut à partir de 7 h (heure de Paris), réglable sur la carte du scan. Un scan à 4 h fait trois vagues de statuts (4 h, 5 h, 6 h) ; l’ordre des iPhones tourne chaque jour.',
      ],
      en: [
        'A server session now says how many posts were skipped because their account is no longer on the iPhone (logged out, banned or renamed), with the list of those accounts and of the accounts seen on the iPhone that had nothing planned.',
        'A session’s per-iPhone chips count every post, no longer only the start of the log.',
        'Daily scan: no status reading from 7 am (Paris time), adjustable on the scan card. A 4 am scan runs three status waves (4, 5 and 6 am); the iPhone order rotates every day.',
      ],
    },
  },
  {
    id: '2026-12-02g',
    date: '2026-12-02',
    title: { fr: 'Nouvelle page d’accueil du site et animation d’entrée', en: 'New website home page and entry animation' },
    items: {
      fr: [
        'À chaque ouverture de ScaleFlow, une courte animation d’entrée : le logo se pose, puis l’écran s’ouvre sur l’application. Un clic la passe.',
        'La page publique du site (avant connexion) est refaite : tous les services (GeeLark, iRemoTech, ScaleFlow Cloud, Reels Facebook), le suivi des comptes, le serveur, la Veille, la Banque et le Studio, avec des animations au défilement.',
      ],
      en: [
        'Every time ScaleFlow opens, a short entry animation: the logo lands, then the screen opens onto the app. One click skips it.',
        'The public website page (before login) has been rebuilt: every service (GeeLark, iRemoTech, ScaleFlow Cloud, Facebook Reels), account tracking, the server, Watch, the Bank and the Studio, with scroll animations.',
      ],
    },
  },
  {
    id: '2026-12-02f',
    date: '2026-12-02',
    title: { fr: 'Veille plus simple : 4 rubriques, recherche, classement des comptes', en: 'Simpler Watch: 4 sections, search, account ranking' },
    items: {
      fr: [
        'La Veille passe de 6 à 4 rubriques : À la une, Explorer, Tendances, Comptes. Reels, photos et favoris sont réunis dans Explorer. La Veille n’est plus dans le menu ni sur l’accueil ScaleFlow : elle est dans la barre de gauche.',
        'Explorer : recherche par mot, #hashtag ou @compte, filtres « Niveau » (×2, ×3, ×10 la normale) et « Durée », bouton « Copier les liens » (à coller dans Genjutsu ou à envoyer à l’équipe), « Afficher plus » sans limite.',
        'Comptes : le classement de tous les comptes suivis (abonnés, Reels et vues sur 7 jours, vues médianes, record, courbe, dernier post), triable et filtrable par pays.',
        'Tendances : les marchés France / Allemagne / USA comparés côte à côte ; un clic sur un hashtag ou une durée ouvre Explorer déjà filtré.',
        'À la une : point vert sur les contenus publiés depuis ta dernière visite. Nouveaux logos : Veille et ScaleFlow Cloud.',
      ],
      en: [
        'Watch goes from 6 to 4 sections: Highlights, Explore, Trends, Accounts. Reels, photos and favourites now live together in Explore. Watch is no longer in the ScaleFlow menu or home page: it sits in the left bar.',
        'Explore: search by word, #hashtag or @account, “Level” (×2, ×3, ×10 the usual) and “Length” filters, a “Copy links” button (paste into Genjutsu or send to the team), unlimited “Show more”.',
        'Accounts: the ranking of every tracked account (followers, Reels and views over 7 days, median views, record, curve, last post), sortable and filterable by country.',
        'Trends: France / Germany / USA markets compared side by side; clicking a hashtag or a length opens Explore already filtered.',
        'Highlights: a green dot on content posted since your last visit. New logos: Watch and ScaleFlow Cloud.',
      ],
    },
  },
  {
    id: '2026-12-02e',
    date: '2026-12-02',
    title: { fr: 'La Veille a son espace, les chiffres ne se mélangent plus', en: 'Watch gets its own space, figures no longer mix' },
    items: {
      fr: [
        'Les chiffres GeeLark (Comptes publiés, Activité, posts de la semaine) ne comptent plus les publications faites sur iRemoTech. Celles d’iRemoTech s’affichent sur sa carte de l’accueil.',
        'La Veille de contenu a son propre espace à gauche, avec une page par rubrique : À la une, Tendances, Reels, Feed, Favoris, Comptes suivis.',
        'Veille : marché Allemagne en plus de France et USA (clique le drapeau d’un compte pour changer son marché), filtres en menus déroulants sur une seule ligne.',
        'Barre de gauche : vrais logos de GeeLark et d’iRemoTech. Reels Facebook devient une page à part « par API », hors de GeeLark.',
        'Accueil : bloc « Pour démarrer » pour une nouvelle agence (relier un service, remplir la Banque, inviter l’équipe, premier post), et un groupe « Agence » dans le menu (équipe, abonnement).',
      ],
      en: [
        'GeeLark figures (Published accounts, Activity, weekly posts) no longer count posts made on iRemoTech. iRemoTech posts show on its own card on the home page.',
        'Content watch has its own space on the left, with one page per section: Highlights, Trends, Reels, Feed, Favourites, Tracked accounts.',
        'Watch: Germany market added next to France and USA (click an account’s flag to change its market), filters as dropdown menus on a single row.',
        'Left bar: real GeeLark and iRemoTech logos. Facebook Reels becomes its own “by API” page, outside GeeLark.',
        'Home: a “Getting started” block for a new agency (connect a service, fill the Bank, invite the team, first post), and an “Agency” group in the menu (team, subscription).',
      ],
    },
  },
  {
    id: '2026-12-02d',
    date: '2026-12-02',
    title: { fr: 'Nouveau ScaleFlow : un accueil, et un espace par service', en: 'New ScaleFlow: one home, and one space per service' },
    items: {
      fr: [
        'Nouvel accueil ScaleFlow : tes services (GeeLark, iRemoTech, Blowsome, Pages Facebook…) avec leurs chiffres et leurs raccourcis, et les outils communs (Banque, Studio, Auto-contenu, Veille, Liens).',
        'La Banque, le Studio, la Veille et les Liens ne sont plus rangés dans GeeLark : ils ont leur propre espace « ScaleFlow », à gauche. Chaque service garde seulement son menu. Un clic sur « Banque » depuis GeeLark ou iRemoTech t’y emmène.',
        'iRemoTech reste ouvert en arrière-plan quand tu vas dans la Banque ou ailleurs : une automatisation lancée sur ce PC continue, et tu retrouves ta page en revenant.',
        'Veille de contenu refaite : en-tête plus léger, le Reel n°1 en grand, et un nouvel onglet « Tendances » (meilleurs créneaux de publication, durée qui marche, hashtags qui reviennent).',
      ],
      en: [
        'New ScaleFlow home: your services (GeeLark, iRemoTech, Blowsome, Facebook Pages…) with their numbers and shortcuts, and the shared tools (Bank, Studio, Auto-content, Watch, Links).',
        'Bank, Studio, Watch and Links no longer live under GeeLark: they have their own “ScaleFlow” space, on the left. Each service only keeps its own menu. Clicking “Bank” from GeeLark or iRemoTech takes you there.',
        'iRemoTech stays open in the background when you go to the Bank or elsewhere: an automation started on this PC keeps running, and you land back on your page when you return.',
        'Content watch redesigned: lighter header, the #1 Reel shown large, and a new “Trends” tab (best posting slots, length that works, recurring hashtags).',
      ],
    },
  },
  {
    id: '2026-12-02c',
    date: '2026-12-02',
    title: { fr: 'Fichiers envoyés sur les iPhones : un nom de vrai iPhone, jamais deux fois le même', en: 'Files sent to iPhones: a real iPhone name, never the same twice' },
    items: {
      fr: ['Avant, la vidéo ou la photo arrivait sur l’iPhone avec son titre de la Banque (« vid 127 · v1 · copie 2 »). Maintenant elle s’appelle comme un fichier d’iPhone (IMG_4821.MP4, IMG_0937.JPG), avec un numéro au hasard différent à chaque fois. Les photos d’un même carrousel se suivent, comme une rafale. Vaut pour Reels, carrousels, Story CTA et photos de profil, sur PC et sur le serveur.'],
      en: ['Before, a video or photo reached the iPhone with its Bank title (“vid 127 · v1 · copie 2”). It is now named like an iPhone file (IMG_4821.MP4, IMG_0937.JPG), with a different random number every time. Photos of one carousel follow each other, like a burst. Applies to Reels, carousels, Story CTA and profile photos, on PC and on the server.'],
    },
  },
  {
    id: '2026-12-02b',
    date: '2026-12-02',
    title: { fr: 'Winners des 30 derniers jours', en: 'Winners from the last 30 days' },
    items: {
      fr: ['Vue Reels (Suivi des comptes) : nouveau bouton « 30 jours ». Les winners (10 000 vues et plus) restent listés pendant 30 jours, même quand ils ne font plus partie des 12 derniers Reels du compte, et comptent dans le rapport par marché.'],
      en: ['Reels view (Account tracking): new “30 days” button. Winners (10,000 views and up) stay listed for 30 days, even once they are no longer among the account’s last 12 Reels, and count in the per-market report.'],
    },
  },
  {
    id: '2026-12-02a',
    date: '2026-12-02',
    title: { fr: 'Statut Instagram : tous les comptes lus, à la cadence permise par iRemoTech', en: 'Instagram status: every account read, at the pace iRemoTech allows' },
    items: {
      fr: [
        'iRemoTech ne lit que 50 comptes par heure pour toute l’agence : ce matin, le scan s’est arrêté à 50 et a sauté les autres. Maintenant il attend et reprend là où il s’était arrêté, jusqu’au dernier compte.',
        'Le scan relit d’abord les comptes et les stats de tous les iPhones, puis lit les statuts (environ 3 h pour 140 comptes) : mieux vaut le programmer tôt, vers 4 h. L’heure se change maintenant directement sur la carte du scan (Serveur › Routines).',
        'La lecture du statut à la demande suit la même limite et dit combien de temps attendre.',
      ],
      en: [
        'iRemoTech only reads 50 accounts per hour for the whole agency: this morning the scan stopped at 50 and skipped the rest. It now waits and picks up where it stopped, down to the last account.',
        'The scan first re-reads accounts and stats on every iPhone, then reads statuses (about 3 h for 140 accounts): better schedule it early, around 4 am. Its time can now be changed right on the scan card (Server › Routines).',
        'On-demand status reads follow the same limit and say how long to wait.',
      ],
    },
  },
  {
    id: '2026-12-01n',
    date: '2026-12-01',
    title: { fr: 'Serveur : vidéo disparue de la Banque remplacée toute seule', en: 'Server: a video missing from the Bank is replaced automatically' },
    items: {
      fr: ['Sur le serveur, si la vidéo prévue pour un compte a disparu de la Banque (supprimée, ou déjà prise ailleurs), une autre vidéo jamais publiée du même dossier est prise à sa place au lieu de sauter le compte. Story CTA : seulement des copies spoofées.'],
      en: ['On the server, if the video planned for an account has disappeared from the Bank (deleted, or already used elsewhere), another never-posted video from the same folder is used instead of skipping the account. Story CTA: spoofed copies only.'],
    },
  },
  {
    id: '2026-12-01m',
    date: '2026-12-01',
    title: { fr: 'Clavier iOS : correction automatique enfin coupée sur tous les iPhones', en: 'iOS keyboard: auto-correction now turned off on every iPhone' },
    items: {
      fr: [
        'Le réglage « Keyboards » n’était pas trouvé sur certains iPhones : la correction automatique restait active et pouvait modifier les légendes.',
        'ScaleFlow ouvre maintenant les Réglages directement et passe par leur recherche (« Auto-Correction »). Testé en vrai sur 4 iPhones.',
      ],
      en: [
        'The “Keyboards” setting wasn’t found on some iPhones: auto-correction stayed on and could change captions.',
        'ScaleFlow now opens Settings directly and uses their search (“Auto-Correction”). Tested for real on 4 iPhones.',
      ],
    },
  },
  {
    id: '2026-12-01l',
    date: '2026-12-01',
    title: { fr: 'Posting iRemoTech : deux blocages corrigés, reprogrammation plus claire', en: 'iRemoTech posting: two blockers fixed, clearer rescheduling' },
    items: {
      fr: [
        'Feuille « About Reels » après Share : son bouton bleu « Share » est maintenant trouvé même quand il est plus haut que d’habitude. Avant, le Reel n’était pas publié.',
        'Pub « Edits: Video Editor » : reconnue même quand son titre est coupé sur deux lignes, et fermée tout de suite. Avant, Next était tapé dans le vide pendant plus d’une minute.',
        'Page Serveur : si « Reprogrammer » ne prend pas, le message dit pourquoi (session déjà démarrée, refus…).',
      ],
      en: [
        '“About Reels” sheet after Share: its blue “Share” button is now found even when it sits higher than usual. Before, the Reel was not published.',
        '“Edits: Video Editor” ad: recognised even when its title wraps on two lines, and closed right away. Before, Next was tapped in vain for over a minute.',
        'Server page: if “Reschedule” doesn’t take effect, the message says why (session already started, refused…).',
      ],
    },
  },
  {
    id: '2026-12-01k',
    date: '2026-12-01',
    title: { fr: 'Serveur : reprogrammer une session à plus tard', en: 'Server: reschedule a session for later' },
    items: {
      fr: [
        'Page Serveur : « 🕒 Reprogrammer » sur une session programmée ou en attente, pour choisir une autre heure de lancement (heure de Paris).',
        'Sur une session interrompue ou arrêtée : « 🕒 Reprendre plus tard » programme la reprise à l’heure choisie (mêmes règles que « Reprendre »).',
      ],
      en: [
        'Server page: “🕒 Reschedule” on a scheduled or waiting session, to pick another start time (Paris time).',
        'On an interrupted or stopped session: “🕒 Resume later” schedules the resume at the chosen time (same rules as “Resume”).',
      ],
    },
  },
  {
    id: '2026-12-01j',
    date: '2026-12-01',
    title: { fr: 'Serveur : supprimer une session de la liste', en: 'Server: delete a session from the list' },
    items: {
      fr: [
        'Page Serveur : bouton ✕ sur chaque session finie (terminée, interrompue ou arrêtée) pour la retirer de la liste. Les posts déjà publiés ne sont pas touchés.',
        'Une session déjà reprise affiche « ↻ reprise lancée » et n’a plus de bouton « Reprendre » : impossible de la reprendre deux fois.',
      ],
      en: [
        'Server page: a ✕ button on each finished session (done, interrupted or stopped) removes it from the list. Posts already published are not affected.',
        'A session already resumed shows “↻ resume started” and no longer has a “Resume” button: it can’t be resumed twice.',
      ],
    },
  },
  {
    id: '2026-12-01i',
    date: '2026-12-01',
    title: { fr: 'Serveur : reprendre une session interrompue', en: 'Server: resume an interrupted session' },
    items: {
      fr: [
        'Page Serveur : bouton « ↻ Reprendre » sur une session interrompue (serveur redémarré) ou arrêtée. Une nouvelle session refait tout ce qui n’a pas été fait.',
        'Les posts réussis ne sont jamais refaits. Le post qui était en cours sur chaque iPhone au moment de la coupure n’est pas relancé (il est peut-être parti) : ces comptes sont listés, à vérifier.',
      ],
      en: [
        'Server page: a “↻ Resume” button on an interrupted (server restarted) or stopped session. A new session redoes everything that wasn’t done.',
        'Successful posts are never redone. The post that was in progress on each iPhone when it stopped is not rerun (it may have gone out): those accounts are listed, to check.',
      ],
    },
  },
  {
    id: '2026-12-01h',
    date: '2026-12-01',
    title: { fr: 'Genjutsu : nouveau prompt WAN par défaut', en: 'Genjutsu: new default WAN prompt' },
    items: {
      fr: ['Le moteur WAN 3.0 utilise le nouveau prompt de l’équipe par défaut : la tenue de la vidéo d’origine est recopiée à l’identique à chaque image, sans rien ajouter ni retirer.'],
      en: ['The WAN 3.0 engine uses the team’s new prompt by default: the outfit of the original video is copied identically at every frame, with nothing added or removed.'],
    },
  },
  {
    id: '2026-12-01g',
    date: '2026-12-01',
    title: { fr: 'Spoofer en copies : plus d’échecs « clé API refusée » sur les longues séries', en: 'Spoof into copies: no more “API key refused” failures on long batches' },
    items: {
      fr: [
        'Sur une longue série (plus d’une heure), les dernières copies échouaient avec « clé API refusée : format de clé invalide » : la connexion de départ avait expiré. Elle est maintenant renouvelée en cours de route, et une copie refusée pour cette raison est refaite.',
        'Nouveau bouton « Refaire les N copie(s) ratée(s) » : relance seulement les copies qui ont échoué, sans refaire les autres.',
        'Même correction pour les copies faites automatiquement par Genjutsu et par la Story CTA.',
      ],
      en: [
        'On a long batch (over an hour), the last copies failed with “API key refused: invalid key format”: the starting login had expired. It is now renewed along the way, and a copy refused for that reason is redone.',
        'New “Redo the N failed copy(ies)” button: reruns only the copies that failed, without redoing the others.',
        'Same fix for the copies made automatically by Genjutsu and by the CTA Story.',
      ],
    },
  },
  {
    id: '2026-12-01f',
    date: '2026-12-01',
    title: { fr: 'Cocher tous les comptes sauf les NEW de moins de 24 h', en: 'Tick every account except NEW ones under 24 h' },
    items: {
      fr: [
        'Écrans de lancement : « ☑ Cocher… › Tous, sauf les NEW de moins de 24 h » coche tous les comptes des iPhones affichés, sans les comptes tout neufs.',
        'Sur chaque iPhone qui a des comptes NEW de moins de 24 h : bouton « ☑ Sauf NEW » pour cocher tous ses autres comptes en un clic.',
      ],
      en: [
        'Launch screens: “☑ Tick… › All except NEW accounts under 24 h” ticks every account of the shown iPhones, without the brand-new ones.',
        'On each iPhone that has NEW accounts under 24 h: a “☑ Except NEW” button ticks all its other accounts in one click.',
      ],
    },
  },
  {
    id: '2026-12-01e',
    date: '2026-12-01',
    title: { fr: 'Options de lancement cochées par défaut', en: 'Launch options ticked by default' },
    items: {
      fr: ['Posting, Story CTA, warm-up… : « iPhones en même temps », « Nouvelle IP avant chaque compte » et « Chaque média une seule fois » sont cochés dès l’ouverture. Tu peux toujours les décocher.'],
      en: ['Posting, CTA Story, warm-up…: “iPhones at the same time”, “New IP before each account” and “Each media only once” are ticked from the start. You can still untick them.'],
    },
  },
  {
    id: '2026-12-01d',
    date: '2026-12-01',
    title: { fr: 'Statut Instagram : message plus clair si le compte manque sur iRemoTech', en: 'Instagram status: clearer message when the account is missing on iRemoTech' },
    items: {
      fr: ['Quand iRemoTech ne connaît pas le compte sur cet iPhone, la fiche explique quoi faire et donne un lien direct vers la page de l’iPhone sur iRemoTech, pour l’y ajouter.'],
      en: ['When iRemoTech doesn’t know the account on this iPhone, the sheet explains what to do and gives a direct link to the iPhone’s page on iRemoTech, to add it there.'],
    },
  },
  {
    id: '2026-12-01c',
    date: '2026-12-01',
    title: { fr: 'Statut Instagram : lecture à la demande', en: 'Instagram status: read on demand' },
    items: {
      fr: [
        'Suivi des comptes : bouton « 🩺 Lire le statut maintenant » dans la fiche d’un compte, et « 🩺 Lire le statut » pour les comptes cochés. iRemoTech vérifie le compte (environ 2 minutes), puis le résultat s’affiche dans la fiche.',
        'Un compte à la fois par iPhone, plusieurs iPhones en même temps. Ne touche pas à l’iPhone pendant la lecture.',
      ],
      en: [
        'Account tracking: a “🩺 Read the status now” button in an account’s sheet, and “🩺 Read the status” for ticked accounts. iRemoTech checks the account (about 2 minutes), then the result shows in the sheet.',
        'One account at a time per iPhone, several iPhones at once. Don’t touch the iPhone during the read.',
      ],
    },
  },
  {
    id: '2026-12-01b',
    date: '2026-12-01',
    title: { fr: 'Scan de 6 h 30 : le statut Instagram de chaque compte est lu aussi', en: '6:30 scan: the Instagram status of each account is read too' },
    items: {
      fr: [
        'Scan quotidien du serveur : après les comptes et les stats, iRemoTech lit le statut Instagram de chaque compte (sain ou signalé, et pourquoi). Compter environ 2 minutes par compte ; 12 iPhones sont traités en même temps.',
        'Suivi des comptes : un compte signalé affiche « Signalé par Instagram », il est rangé dans « Problèmes », et sa fiche a un bloc « Statut Instagram » (raisons, compte professionnel ou non, date de la lecture). Le même statut pour toute l’équipe.',
        'Pendant la lecture du statut, l’iPhone ne doit rien faire d’autre : évite de lancer une session sur ces iPhones juste après 6 h 30. Bouton « 🩺 Statut : oui / non » sur la routine du scan (page Serveur) pour le couper.',
        'Stats : une lecture refusée par le fournisseur (trop de demandes d’un coup) ne marque plus un compte « introuvable » ni « 0 Reel » à tort ; les anciens chiffres sont gardés.',
      ],
      en: [
        'Daily server scan: after the accounts and the stats, iRemoTech reads the Instagram status of each account (healthy or flagged, and why). Allow about 2 minutes per account; 12 iPhones are handled at the same time.',
        'Account tracking: a flagged account shows “Flagged by Instagram”, sits in “Problems”, and its sheet has an “Instagram status” block (reasons, professional account or not, date of the read). The same status for the whole team.',
        'While the status is being read the iPhone must do nothing else: avoid starting a session on these iPhones right after 6:30. A “🩺 Status: on / off” button on the scan routine (Server page) turns it off.',
        'Stats: a read refused by the provider (too many requests at once) no longer marks an account “not found” or “0 Reels” by mistake; the previous figures are kept.',
      ],
    },
  },
  {
    id: '2026-12-01a',
    date: '2026-12-01',
    title: { fr: 'Liens CTA automatiques : un domaine, et chaque compte a son lien', en: 'Automatic CTA links: one domain, and each account gets its link' },
    items: {
      fr: [
        'Story CTA : écris ton nom de domaine une seule fois (« Domaine des liens CTA »). Chaque compte reçoit tout seul le lien domaine/nomducompte, avec son nom Instagram en minuscules sans point, tiret bas ni autre signe (@lina.rose_fr → domaine/linarosefr).',
        'Un nouveau compte a son lien tout de suite, sans rien saisir. Si tu changes de domaine, tous les liens suivent.',
        'Un lien écrit à la main pour un compte reste prioritaire ; le bouton « Tout en automatique » remet les comptes choisis sur le lien du domaine.',
        'Valable partout : Story CTA sur ton PC, sur le serveur et dans les routines, page Comptes Instagram et fiche du compte. La liste des liens est repliée quand ils sont tous automatiques.',
      ],
      en: [
        'CTA Story: write your domain name once (“CTA link domain”). Each account automatically gets the link domain/accountname, with its Instagram name in lower case without dots, underscores or other signs (@lina.rose_fr → domain/linarosefr).',
        'A new account has its link right away, with nothing to type. If you change the domain, every link follows.',
        'A link written by hand for an account still takes priority; the “All automatic” button puts the chosen accounts back on the domain link.',
        'Works everywhere: CTA Story on your PC, on the server and in routines, the Instagram accounts page and the account sheet. The link list is collapsed when they are all automatic.',
      ],
    },
  },
  {
    id: '2026-11-30r',
    date: '2026-11-30',
    title: { fr: 'Les comptes ne clignotent plus · tout ce qui est programmé est à l’heure de Paris', en: 'Accounts no longer flicker · everything scheduled uses Paris time' },
    items: {
      fr: [
        'Comptes qui apparaissaient puis disparaissaient sur plusieurs pages : chaque PC ouvert réécrivait toutes les 2 minutes la liste des comptes de chaque iPhone avec ses propres lectures, et deux PC se contredisaient. Maintenant, une lecture ne remplace la liste que si elle est plus récente que la dernière mise à jour. Un « Détecter » ou un compte retiré à la main n’est plus annulé 2 minutes après.',
        'La page Comptes Instagram montre la même liste que les autres pages.',
        'Sessions programmées, routines et scan quotidien : l’heure choisie est l’heure de Paris, quel que soit le réglage de l’ordinateur (c’est écrit à côté du champ). Si ton ordinateur n’est pas à l’heure de Paris, ScaleFlow affiche aussi l’heure chez toi.',
      ],
      en: [
        'Accounts that appeared then disappeared on several pages: every open PC rewrote each iPhone’s account list every 2 minutes with its own reads, and two PCs contradicted each other. Now a read only replaces the list if it is newer than the last update. A “Detect” or an account removed by hand is no longer undone 2 minutes later.',
        'The Instagram accounts page shows the same list as the other pages.',
        'Scheduled sessions, routines and the daily scan: the chosen time is Paris time, whatever the computer’s setting (it is written next to the field). If your computer is not on Paris time, ScaleFlow also shows the time where you are.',
      ],
    },
  },
  {
    id: '2026-11-30q',
    date: '2026-11-30',
    title: { fr: 'iPhones neufs : l’accès aux photos est accordé tout seul · stats qui ne changent plus après l’affichage', en: 'New iPhones: photo access is granted automatically · stats no longer change after they show' },
    items: {
      fr: [
        'Posting sur un iPhone neuf : la fenêtre iOS « autoriser l’accès aux photos » est maintenant reconnue à ses boutons et « Allow Full Access » est tapé tout de suite (avant, ScaleFlow tapait « Continue » en boucle derrière la fenêtre et le post ratait). Les demandes d’accès à la caméra et au micro sont acceptées aussi.',
        'L’IA de secours ne peut plus refuser l’accès aux photos : ces fenêtres sont réglées par ScaleFlow avant qu’elle regarde l’écran. Avant, elle tapait « Don’t Allow », Instagram ne voyait plus aucune vidéo et tous les posts suivants de l’iPhone rataient.',
        'Galerie d’Instagram vide (accès aux photos refusé) : ScaleFlow tente de le rendre par les Réglages de l’iPhone. Si ça ne marche pas, l’iPhone s’arrête au bout de 2 essais avec une alerte rouge qui dit quoi faire (Réglages › Instagram › Photos › Accès complet), au lieu de perdre 8 minutes par post.',
        'Fini les « Next » tapés 12 fois à l’aveugle : si l’écran ne change plus, ScaleFlow s’arrête ; il ne tape plus rien sur l’écran d’accueil ni dans une autre app (un tap ouvrait Apple Music).',
        'Liste des comptes introuvable : deux secours de plus (appui long sur l’onglet Profil, puis l’IA). Quand iRemoTech refuse les captures d’écran, le journal en donne la raison au lieu de « iPhone jailbreaké ? ».',
        'Stats : les chiffres ne s’affichent qu’une fois toutes les données arrivées (un court « chargement » à la place). Avant, la page montrait des « 0 » ou d’anciens chiffres, puis les bons 2 secondes plus tard. Quand les stats Instagram sont en cours de relecture, c’est écrit (« Lecture des stats : 16 / 300 »).',
      ],
      en: [
        'Posting on a new iPhone: the iOS “allow photo access” window is now recognised by its buttons and “Allow Full Access” is tapped right away (before, ScaleFlow kept tapping “Continue” behind the window and the post failed). Camera and microphone requests are accepted too.',
        'The backup AI can no longer refuse photo access: ScaleFlow answers these windows before the AI looks at the screen. Before, it tapped “Don’t Allow”, Instagram could no longer see any video and every following post on that iPhone failed.',
        'Empty Instagram gallery (photo access denied): ScaleFlow tries to restore it through the iPhone’s Settings. If that fails, the iPhone stops after 2 tries with a red alert saying what to do (Settings › Instagram › Photos › Full Access), instead of losing 8 minutes per post.',
        'No more “Next” tapped 12 times blindly: if the screen stops changing, ScaleFlow stops; it no longer taps anything on the home screen or in another app (a tap used to open Apple Music).',
        'Account list not found: two more fallbacks (long press on the Profile tab, then the AI). When iRemoTech refuses screen captures, the log gives the reason instead of “jailbroken iPhone?”.',
        'Stats: figures only show once all the data has arrived (a short “loading” instead). Before, the page showed zeros or old figures, then the right ones 2 seconds later. When Instagram stats are being re-read, it says so (“Reading stats: 16 / 300”).',
      ],
    },
  },
  {
    id: '2026-11-30p',
    date: '2026-11-30',
    title: { fr: 'Lancements et Serveur plus simples : menus déroulants, plusieurs iPhones détectés à la fois', en: 'Simpler launches and Server: drop-down menus, several iPhones detected at once' },
    items: {
      fr: ['Écrans de lancement : une seule ligne de menus déroulants (Groupe, Marché, « Cocher… », « Plus ») à la place des rangées de boutons ; les longues explications passent en info-bulle « i ». « Quand et où ? » devient un menu déroulant.', 'Barre de lancement toujours visible en bas de l’écran tant que l’étape « Lancer » est plus bas, et « Avant de lancer » : comptes de moins de 24 h, déjà publiés aujourd’hui, sans lien CTA, iPhone hors ligne, pas assez de vidéos.', 'Détection : plusieurs iPhones en même temps (avant, un seul à la fois), avec « Tout détecter » sur la page Téléphones.', 'NEW vert plein = moins de 24 h, NEW bleu en contour = moins de 3 jours.', 'Suivi des comptes : la fiche d’un compte s’ouvre maintenant à l’écran, sans avoir à remonter en haut de la page.', 'Serveur : frise « Aujourd’hui sur le serveur » (ce qui a tourné, tourne ou est prévu), bloc « Pourquoi ça a raté » sur 24 h, et détail d’une session plus lisible (iPhones en tuiles, échecs avec leur raison).'],
      en: ['Launch screens: a single line of drop-down menus (Group, Market, “Tick…”, “More”) instead of rows of buttons; long explanations move to an “i” tooltip. “When and where?” becomes a drop-down.', 'Launch bar always visible at the bottom of the screen while the “Launch” step is further down, and “Before launching”: accounts under 24 h old, already posted today, without a CTA link, iPhone offline, not enough videos.', 'Detection: several iPhones at the same time (before, one at a time), with “Detect all” on the Phones page.', 'Solid green NEW = under 24 h, outlined blue NEW = under 3 days.', 'Account tracking: an account’s sheet now opens on screen, without having to scroll back to the top of the page.', 'Server: “Today on the server” timeline (what ran, is running or is planned), “Why it failed” block over 24 h, and a clearer session detail (iPhones as tiles, failures with their reason).'],
    },
  },
  {
    id: '2026-11-30o',
    date: '2026-11-30',
    title: { fr: 'iRemoTech repensé pour les managers : suivi des comptes, accueil « à traiter », lancements plus rapides', en: 'iRemoTech rethought for managers: account tracking, “to handle” home, faster launches' },
    items: {
      fr: ['Nouveau « Suivi des comptes » (ancien Résultats, remonté sous Accueil dans le menu) : des segments en un clic avec leur compteur (Problèmes, À surveiller, Inactifs 48 h, Sans Reel aujourd’hui, Sans Story CTA, Winners, Nouveaux), un tableau regroupé par iPhone ou par marché avec les totaux de chaque groupe, des colonnes triables, la tendance des 12 derniers Reels et une colonne « À faire » pour chaque compte.', 'Fiche compte : clique un compte pour voir ses chiffres, ses derniers Reels en images, ses dernières automatisations et son lien CTA. Les managers peuvent y poser une étiquette (Winner, À surveiller, À couper, En pause) et une note, partagées avec l’équipe.', 'Coche des comptes puis « Poster des Reels », « Story CTA » ou « Warm-up » : l’écran de lancement s’ouvre avec ces comptes déjà cochés. Bouton « Exporter » pour un tableur.', 'Accueil : « À traiter aujourd’hui » (ce qui demande une action, du plus urgent au moins urgent) et un résumé par marché ; un clic ouvre le suivi au bon endroit.', 'Écrans de lancement : « Cocher d’un clic » (sans Reel aujourd’hui, sans Story CTA, inactifs, winners) et comptes affichés en pastilles compactes (bouton « Détails » pour tout revoir en toutes lettres).', 'Menu réorganisé : Accueil, Suivi des comptes, Serveur, puis « Lancer » et « iPhones et comptes ».'],
      en: ['New “Account tracking” (formerly Results, moved up under Home in the menu): one-click segments with their count (Problems, To watch, Inactive 48 h, No Reel today, No CTA Story, Winners, New), a table grouped by iPhone or by market with each group’s totals, sortable columns, the trend of the last 12 Reels and a “To do” column for each account.', 'Account sheet: click an account to see its numbers, its latest Reels as images, its latest automations and its CTA link. Managers can set a tag (Winner, To watch, To cut, Paused) and a note, shared with the team.', 'Tick accounts then “Post Reels”, “CTA Story” or “Warm-up”: the launch screen opens with these accounts already ticked. “Export” button for a spreadsheet.', 'Home: “To handle today” (what needs an action, most urgent first) and a summary by market; one click opens the tracking at the right place.', 'Launch screens: “Tick in one click” (no Reel today, no CTA Story, inactive, winners) and accounts shown as compact chips (“Details” button to see everything in full again).', 'Menu reorganised: Home, Account tracking, Server, then “Launch” and “iPhones and accounts”.'],
    },
  },
  {
    id: '2026-11-30n',
    date: '2026-11-30',
    title: { fr: 'Alerte rouge quand un iPhone a un problème · Genjutsu : 1 fichier = l’original seul', en: 'Red alert when an iPhone has a problem · Genjutsu: 1 file = the original only' },
    items: {
      fr: ['iPhone hors ligne ou verrouillé pendant un lancement : une alerte rouge nomme le téléphone et la raison. Sur ton PC, elle reste en haut de la page jusqu’à ce que tu la fermes ; pour une session du serveur, elle s’affiche sur la session dans Serveur.', 'Genjutsu, Spoof auto : le nombre choisi compte maintenant l’original. 1 = l’original seul, 2 = l’original + 1 version spoofée, etc. Le champ s’appelle « Fichiers ».'],
      en: ['iPhone offline or locked during a run: a red alert names the phone and the reason. On your PC it stays at the top of the page until you close it; for a server session it shows on the session in Server.', 'Genjutsu, auto spoof: the number you pick now counts the original. 1 = the original only, 2 = the original + 1 spoofed version, and so on. The field is called “Files”.'],
    },
  },
  {
    id: '2026-11-30m',
    date: '2026-11-30',
    title: { fr: 'iPhones : hors ligne ou verrouillé = sauté tout de suite, Story CTA plus fiable', en: 'iPhones: offline or locked = skipped at once, more reliable CTA Story' },
    items: {
      fr: ['Un iPhone hors ligne chez iRemoTech, ou resté sur son écran de verrouillage, est maintenant sauté tout de suite avec la raison écrite dans Résultats. Avant, chaque compte de ce téléphone perdait environ 5 minutes.', 'Écran de verrouillage : ScaleFlow essaie de le déverrouiller avant de sauter le téléphone.', 'Story CTA : si le média n’a pas été ouvert depuis la galerie, il est retapé ; l’écran du lien est reconnu même quand le tiroir des stickers se lit derrière ; l’écran Meta sur la publicité est fermé par son bouton bleu.', 'Mode avion : si le réseau n’est pas revenu, ScaleFlow l’attend jusqu’à 1 minute de plus avant de rouvrir Instagram.'],
      en: ['An iPhone that is offline at iRemoTech, or stuck on its lock screen, is now skipped at once with the reason written in Results. Before, each account on that phone lost about 5 minutes.', 'Lock screen: ScaleFlow tries to unlock it before skipping the phone.', 'CTA Story: if the media was not opened from the gallery, it is tapped again; the link screen is recognised even when the sticker tray reads behind it; the Meta ads screen is closed with its blue button.', 'Airplane mode: if the network is not back, ScaleFlow waits up to 1 more minute before reopening Instagram.'],
    },
  },
  {
    id: '2026-11-30l',
    date: '2026-11-30',
    title: { fr: 'Résultats : vue « 🏆 Reels » avec miniatures, winners et rapport par marché', en: 'Results: “🏆 Reels” view with thumbnails, winners and report by market' },
    items: {
      fr: ['iRemoTech › Résultats › « 🏆 Reels » : tous les Reels publiés ces 24 h, 48 h, 72 h ou 7 jours, avec leur miniature, classés par vues. Un clic ouvre le Reel sur Instagram.', 'Paliers winner en couleur : 10k+ (bleu), 50k+ (rose), 🏆 100k+ (or). Clique un palier pour ne voir que ses Reels.', 'Rapport par marché : chiffres, winners, bonnes nouvelles (compte avec un Reel à plus de 10 000 vues) et mauvaises nouvelles (compte introuvable, passé en privé, sans Reel publié, portée faible). Bouton « Copier le rapport » pour l’envoyer aux VA.', 'Clique « ↻ Relire les stats » une fois pour faire apparaître les Reels et leurs miniatures (ou attends le scan de demain matin).'],
      en: ['iRemoTech › Results › “🏆 Reels”: every Reel posted in the last 24 h, 48 h, 72 h or 7 days, with its thumbnail, sorted by views. One click opens the Reel on Instagram.', 'Winner tiers in colour: 10k+ (blue), 50k+ (pink), 🏆 100k+ (gold). Click a tier to see only its Reels.', 'Report by market: numbers, winners, good news (account with a Reel above 10,000 views) and bad news (account not found, switched to private, no Reel posted, low reach). “Copy the report” button to send it to the VAs.', 'Click “↻ Re-read stats” once to bring up the Reels and their thumbnails (or wait for tomorrow morning’s scan).'],
    },
  },
  {
    id: '2026-11-30k',
    date: '2026-11-30',
    title: { fr: 'Serveur : scan quotidien des comptes + stats (6 h 30)', en: 'Server: daily account scan + stats (6:30 am)' },
    items: {
      fr: ['iRemoTech › Serveur › Routines : nouveau « 🔍 Scan quotidien des comptes + stats ». Choisis l’heure (6 h 30 par défaut) et clique « Activer ».', 'Chaque matin, PC éteint, le serveur relit les comptes de tous les iPhones (nouveaux comptes ajoutés, déconnectés retirés), puis lit les stats Instagram de tous les comptes. Les jailbreaks sont laissés de côté.', 'Le programme serveur passe en version 6 : il se met à jour tout seul dans l’heure quand aucune session ne tourne.'],
      en: ['iRemoTech › Server › Routines: new “🔍 Daily account scan + stats”. Pick the time (6:30 am by default) and click “Enable”.', 'Every morning, with your PC off, the server re-reads the accounts of every iPhone (new accounts added, logged-out ones removed), then reads the Instagram stats of every account. Jailbroken phones are left aside.', 'The server program moves to version 6: it updates itself within the hour when no session is running.'],
    },
  },
  {
    id: '2026-11-30j',
    date: '2026-11-30',
    title: { fr: 'iPhones : option « Reel d’essai » (Trial), en bêta', en: 'iPhones: “Trial Reel” option, in beta' },
    items: {
      fr: ['Posting Reels sur iPhone (PC et serveur) : nouvelle case « 🧪 Reel d’essai (Trial) ». Le Reel est montré d’abord aux non-abonnés.', 'Sécurité : l’interrupteur « Trial » est allumé puis vérifié à l’écran avant Share. S’il est absent (compte non professionnel) ou non vérifié, rien n’est publié — jamais un Reel normal à la place.', 'Bêta : pas encore essayé sur un vrai iPhone. Lance-le d’abord sur un seul compte.'],
      en: ['Reels posting on iPhone (PC and server): new “🧪 Trial Reel” checkbox. The Reel is shown to non-followers first.', 'Safety: the “Trial” switch is turned on then checked on screen before Share. If it is missing (non-professional account) or not verified, nothing is posted — never a normal Reel instead.', 'Beta: not yet tried on a real iPhone. Run it on a single account first.'],
    },
  },
  {
    id: '2026-11-30i',
    date: '2026-11-30',
    title: { fr: 'Story CTA : liens sans « https:// »', en: 'CTA Story: links without “https://”' },
    items: {
      fr: ['Les liens CTA s’affichent, s’enregistrent et sont tapés dans le sticker sans « https:// » (ex. mon-lien.com/compte). Les liens déjà enregistrés sont nettoyés automatiquement, rien à refaire.'],
      en: ['CTA links are shown, saved and typed into the sticker without “https://” (e.g. my-link.com/account). Links already saved are cleaned automatically, nothing to redo.'],
    },
  },
  {
    id: '2026-11-30h',
    date: '2026-11-30',
    title: { fr: 'Story CTA : l’original n’est jamais publié ni supprimé', en: 'CTA Story: the original is never posted or deleted' },
    items: {
      fr: ['Story CTA (PC, serveur et routines) : seules les copies spoofées (« photo · copie 1 »…) sont publiées. Une photo sans copie est laissée de côté : elle n’est ni publiée ni supprimée.', 'L’option « Retirer de la Banque une fois publiée » de la Story CTA disparaît : une copie publiée part à la corbeille (7 jours), l’original reste toujours dans la Banque.'],
      en: ['CTA Story (PC, server and routines): only spoofed copies (“photo · copie 1”…) are posted. A photo without a copy is left aside: it is neither posted nor deleted.', 'The CTA Story option “Remove from the Bank once posted” is gone: a posted copy goes to the trash (7 days), the original always stays in the Bank.'],
    },
  },
  {
    id: '2026-11-30g',
    date: '2026-11-30',
    title: { fr: 'Comptes : compteurs du jour remis à zéro à minuit', en: 'Accounts: daily counters reset at midnight' },
    items: {
      fr: ['Sur les comptes, « 5 Reels · CTA ✓ » et l’étiquette ÉCHEC ne comptent plus que la journée en cours : tout repart de zéro à minuit (avant : les dernières 24 h).', 'Les grands nombres de vues s’écrivent en millions : « 1.4M » au lieu de « 1366k ».'],
      en: ['On accounts, “5 Reels · CTA ✓” and the FAILED tag now only count the current day: everything resets at midnight (before: the last 24 h).', 'Large view counts are written in millions: “1.4M” instead of “1366k”.'],
    },
  },
  {
    id: '2026-11-30f',
    date: '2026-11-30',
    title: { fr: 'Genjutsu : nouveau prompt WAN par défaut', en: 'Genjutsu: new default WAN prompt' },
    items: {
      fr: ['Le prompt par défaut du moteur WAN 3.0 (une modèle) est remplacé par la nouvelle version de l’équipe. Les options « garder les textes » et « tenue » fonctionnent comme avant ; les presets enregistrés ne changent pas.'],
      en: ['The default prompt of the WAN 3.0 engine (single model) is replaced with the team’s new version. The “keep texts” and “outfit” options work as before; saved presets are unchanged.'],
    },
  },
  {
    id: '2026-11-30e',
    date: '2026-11-30',
    title: { fr: 'Tri par marché et Reels viraux à jour chaque jour', en: 'Sort by market and viral Reels refreshed every day' },
    items: {
      fr: ['Comptes Instagram et Résultats : filtre par marché qui marche vraiment. Le marché d’un compte = le sien, sinon celui de son iPhone (un iPhone US = tous ses comptes US), sinon deviné d’après le groupe ou le nom de l’iPhone (« LINA GER » → Allemagne). Le choix des iPhones utilise la même règle.', 'Stats Instagram et badges « 🚀 » relus une fois par JOUR (dès la première ouverture de la journée), et plus « 24 h après la dernière lecture » : les viraux sont à jour avant le posting.', 'Correctif : rafraîchir la page pendant la lecture des stats bloquait les comptes restants pendant 12 h. Ils sont maintenant repris tout de suite.', 'Un Reel viral sorti de la fenêtre de 48 h n’est plus affiché. Le bouton ↻ du choix des iPhones relit aussi les stats du jour.'],
      en: ['Instagram accounts and Results: a market filter that really works. An account’s market = its own, otherwise its iPhone’s (a US iPhone = all its accounts US), otherwise guessed from the iPhone’s group or name (“LINA GER” → Germany). The iPhone picker uses the same rule.', 'Instagram stats and “🚀” badges re-read once per DAY (from the first opening of the day), no longer “24 h after the last read”: viral Reels are up to date before posting.', 'Fix: refreshing the page while stats were being read blocked the remaining accounts for 12 h. They are now picked up right away.', 'A viral Reel that left the 48 h window is no longer shown. The ↻ button of the iPhone picker also re-reads today’s stats.'],
    },
  },
  {
    id: '2026-11-30d',
    date: '2026-11-30',
    title: { fr: 'Comptes NEW : deux niveaux', en: 'NEW accounts: two levels' },
    items: {
      fr: ['Les comptes récents ont maintenant deux étiquettes distinctes : « NEW < 1 j » (vert, ajouté il y a moins de 24 h) et « NEW < 3 j » (bleu) — dans le choix des iPhones, la page Comptes et les Résultats.', 'Résultats : la colonne État suit aussi (« Nouveau < 1 j » en vert, « Nouveau < 3 j » en bleu, liseré de la ligne de la même couleur), avec un filtre pour chaque niveau.'],
      en: ['Recent accounts now have two distinct tags: “NEW < 1 d” (green, added less than 24 h ago) and “NEW < 3 d” (blue) — in the iPhone picker, the Accounts page and Results.', 'Results: the Status column follows too (“New < 1 d” in green, “New < 3 d” in blue, row accent in the same colour), with a filter for each level.'],
    },
  },
  {
    id: '2026-11-30c',
    date: '2026-11-30',
    title: { fr: 'iRemoTech : écrans de lancement simplifiés', en: 'iRemoTech: simpler launch screens' },
    items: {
      fr: ['Étape « Lancer » : un seul choix « Quand et où ? » — Maintenant sur ce PC, Maintenant sur le serveur, Plus tard, ou Tous les jours. Seul le réglage du choix retenu s’affiche (date, ou jours et heures).', 'Options (iPhones en même temps, nouvelle IP, média unique) repliées sur une ligne qui résume ce qui est actif ; clique « modifier » pour les changer.', 'Choix des iPhones : les filtres (âge, groupe, marché) sont rangés derrière un bouton « Filtres », la légende a disparu, et chaque compte n’affiche plus que NEW, ce qu’il a publié aujourd’hui (« 2 Reels · CTA ✓ »), ÉCHEC et les Reels viraux.', 'Sous le bouton Lancer, seules les sessions serveur en cours, en attente ou finies depuis moins de 30 min restent affichées.'],
      en: ['“Launch” step: a single “When and where?” choice — Now on this PC, Now on the server, Later, or Every day. Only the setting of the chosen option shows (date, or days and times).', 'Options (iPhones at the same time, new IP, single-use media) folded into one line summarising what is active; click “edit” to change them.', 'iPhone picker: filters (age, group, market) are behind a “Filters” button, the legend is gone, and each account only shows NEW, what it posted today (“2 Reels · CTA ✓”), FAILED and viral Reels.', 'Under the Launch button, only server sessions that are running, waiting or finished less than 30 min ago stay visible.'],
    },
  },
  {
    id: '2026-11-30b',
    date: '2026-11-30',
    title: { fr: 'Routines : des lancements qui se répètent tout seuls', en: 'Routines: launches that repeat by themselves' },
    items: {
      fr: ['🔁 Répéter : sous « ☁ Sur le serveur », coche « Répéter », choisis les jours et les heures (ex. tous les jours à 14:00 et 19:30) et clique « Créer la routine ». Le serveur relance ce lancement tout seul, PC éteint : Reels depuis un dossier de la Banque, Story CTA ou warm-up.', 'À chaque passage, le serveur prend des vidéos jamais publiées du dossier et génère de nouvelles descriptions. Si tous les comptes d’un iPhone sont cochés, la routine suit aussi les comptes ajoutés plus tard.', 'Onglet Serveur › Routines : prochain passage, dernier passage, pause / reprise, « ▶ Maintenant », suppression. Une erreur (ex. plus assez de vidéos) s’affiche sur la routine.', 'Téléphones : une carte par iPhone (groupe, type et marché, comptes, « Détecter » bien visible, ajout à la main), sans les étiquettes d’état qui chargeaient l’écran.'],
      en: ['🔁 Repeat: under “☁ On the server”, tick “Repeat”, choose the days and times (e.g. every day at 14:00 and 19:30) and click “Create the routine”. The server relaunches it by itself, PC off: Reels from a Bank folder, CTA Story or warm-up.', 'On each run, the server takes never-posted videos from the folder and generates new descriptions. If all the accounts of an iPhone are ticked, the routine also follows accounts added later.', 'Server tab › Routines: next run, last run, pause / resume, “▶ Now”, delete. An error (e.g. not enough videos left) shows on the routine.', 'Phones: one card per iPhone (group, type and market, accounts, a clearly visible “Detect”, manual add), without the status tags that cluttered the screen.'],
    },
  },
  {
    id: '2026-11-30',
    date: '2026-11-30',
    title: { fr: 'iRemoTech : nouvel Accueil, écrans allégés', en: 'iRemoTech: new Home, lighter screens' },
    items: {
      fr: ['Accueil refait : « Que veux-tu faire ? » avec une grosse carte par action (Reels, Story CTA, setup, warm-up, création de comptes, résultats, serveur, iPhones), puis les chiffres du jour (iPhones en ligne, comptes, abonnés, Reels et vues 24 h, Story CTA en ligne, viraux).', 'Résultats : la liste des comptes défile avec la page (plus besoin de viser le tableau avec la souris), l’en-tête reste visible.', 'Le menu « Serveur » est remonté en haut, juste sous Accueil.', 'Choix des iPhones : légende des étiquettes (NEW, SETUP, CTA, REEL, WARM, ÉCHEC), aide repliée derrière « ⓘ un iPhone manque ? », bannière moins haute.', 'La carte « Sessions sur le serveur » sous les boutons Lancer ne se déplie plus toute seule et ne montre que les sessions des dernières 24 h.'],
      en: ['Home redone: “What do you want to do?” with one big card per action (Reels, CTA Story, setup, warm-up, account creation, results, server, iPhones), then today’s figures (iPhones online, accounts, followers, 24 h Reels and views, CTA Stories live, viral).', 'Results: the account list scrolls with the page (no need to aim at the table with the mouse), the header stays visible.', 'The “Server” menu moved to the top, right under Home.', 'iPhone picker: tag legend (NEW, SETUP, CTA, REEL, WARM, FAILED), help folded behind “ⓘ an iPhone missing?”, shorter banner.', 'The “Sessions on the server” card under the Launch buttons no longer unfolds by itself and only shows the last 24 h.'],
    },
  },
  {
    id: '2026-11-29h',
    date: '2026-11-29',
    title: { fr: 'Nouvelle page Serveur + lancements programmés', en: 'New Server page + scheduled launches' },
    items: {
      fr: ['iRemoTech › Serveur : état de chaque serveur (en ligne, processeur, mémoire, sessions en cours), chiffres des dernières 24 h (tâches faites, taux de réussite) et toutes les sessions avec filtres.', 'Chaque session se déplie : avancement par iPhone, résultat compte par compte (✓ / ✗), journal détaillé, bouton « Copier le journal ».', '⏰ Programmer : sous la case « ☁ Sur le serveur », choisis une date et une heure — le serveur lance la session tout seul, ScaleFlow fermé. « Lancer maintenant » ou « Annuler » tant qu’elle n’a pas démarré.', '↻ Relancer les ratés : une nouvelle session avec seulement les tâches qui ont échoué. Un post dont le bouton de publication a été touché n’est jamais relancé tout seul (il est marqué « à vérifier »).', 'Corrections d’affichage : le journal d’un lancement ne se reconstruit plus à chaque ligne (il sautait / perdait sa position), et plus de « Aucun serveur en ligne » ou « Aucun compte détecté » affiché une seconde au chargement.'],
      en: ['iRemoTech › Server: status of each server (online, CPU, memory, running sessions), figures for the last 24 h (tasks done, success rate) and every session with filters.', 'Each session unfolds: progress per iPhone, result per account (✓ / ✗), detailed log, “Copy log” button.', '⏰ Schedule: under the “☁ On the server” switch, pick a date and time — the server starts the session by itself, ScaleFlow closed. “Start now” or “Cancel” as long as it has not started.', '↻ Relaunch the failed: a new session with only the tasks that failed. A post whose publish button was tapped is never relaunched automatically (it is marked “to check”).', 'Display fixes: a launch log is no longer rebuilt on every line (it jumped / lost its position), and no more “No server online” or “No account detected” shown for a second while loading.'],
    },
  },
  {
    id: '2026-11-29g',
    date: '2026-11-29',
    title: { fr: 'Posting : sous-dossiers ignorés, plus de CTA / PDP en Reel', en: 'Posting: subfolders ignored, no more CTA / PFP as Reels' },
    items: {
      fr: ['Posting iRemoTech (Reels, carrousel, Story CTA) depuis un dossier : seuls les médias rangés DIRECTEMENT dans ce dossier sont pris, plus jamais ceux de ses sous-dossiers.', 'Et les médias d’un dossier « CTA », « Story », « Stories », « PDP », « PFP » ou « Photo de profil » ne partent jamais en Reel ni en carrousel, même ajoutés au pool à la main (« Tout ajouter »). Le journal indique combien ont été écartés.'],
      en: ['iRemoTech posting (Reels, carousel, CTA Story) from a folder: only media stored DIRECTLY in that folder are used, never those of its subfolders.', 'And media from a “CTA”, “Story”, “Stories”, “PDP”, “PFP” or “Profile picture” folder are never posted as a Reel or carousel, even added to the pool by hand (“Add all”). The log says how many were left out.'],
    },
  },
  {
    id: '2026-11-29f',
    date: '2026-11-29',
    title: { fr: 'Serveur : suivi en direct et Claude en renfort', en: 'Server: live tracking and Claude as backup' },
    items: {
      fr: ['Sessions sur le serveur : carte de suivi avec barre de progression (réussis en vert, ratés en rouge), une ligne par iPhone (✓ / ✗ / comptes introuvables, étape en cours), journal détaillé et bouton « Copier le journal ». La session en cours s’ouvre toute seule ; le suivi est aussi sur l’Accueil et la page Résultats.', 'Claude intervient maintenant aussi sur le serveur quand un écran est inconnu ou qu’une étape échoue (avant, il ne pouvait pas : le serveur n’a pas de session ScaleFlow).'],
      en: ['Server sessions: tracking card with a progress bar (successes in green, failures in red), one row per iPhone (✓ / ✗ / accounts not found, current step), detailed log and a “Copy log” button. The running session opens by itself; tracking is also on Home and the Results page.', 'Claude now also steps in on the server when a screen is unknown or a step fails (before, it could not: the server has no ScaleFlow session).'],
    },
  },
  {
    id: '2026-11-29e',
    date: '2026-11-29',
    title: { fr: 'iRemoTech : tout peut tourner sur le serveur (PC éteint)', en: 'iRemoTech: everything can run on the server (PC off)' },
    items: {
      fr: ['La case « ☁ Sur le serveur (PC éteint) » revient, et pour tous les lancements : Reels, carrousel photo, Story CTA, setup de profil et warm-up. La session part dans la file, un serveur ScaleFlow la fait tourner, tu peux fermer ScaleFlow.', 'Les sessions du serveur alimentent maintenant la page Résultats, retirent de la Banque les médias publiés et mettent à jour les Story CTA faites, comme un lancement depuis la page.', 'Il faut un serveur installé (une commande) : sans serveur en ligne, la session attend.'],
      en: ['The “☁ On the server (PC off)” switch is back, for every launch: Reels, photo carousel, CTA Story, profile setup and warm-up. The session goes to the queue, a ScaleFlow server runs it, you can close ScaleFlow.', 'Server sessions now feed the Results page, remove posted media from the Bank and update the CTA stories done, like a launch from the page.', 'A server must be installed (one command): with no server online, the session waits.'],
    },
  },
  {
    id: '2026-11-29d',
    date: '2026-11-29',
    title: { fr: 'Genjutsu : rendus plus lisibles', en: 'Genjutsu: more readable renders' },
    items: {
      fr: ['Cartes des rendus plus grandes : le nom de la modèle s’affiche en entier, avec « par qui · moteur · résolution » juste dessous ; barre de progression plus visible, crédits en étiquette, lien du reel et boutons qui ne se chevauchent plus.', 'Le bouton « Lancer » reste visible en bas de l’écran pendant que tu règles la modèle, les vidéos et le rendu. Le fonctionnement ne change pas.'],
      en: ['Bigger render cards: the model name shows in full, with “by whom · engine · resolution” right below; a more visible progress bar, credits as a tag, reel link and buttons that no longer overlap.', 'The “Launch” button stays visible at the bottom of the screen while you set the model, the videos and the render. Nothing changes in how it works.'],
    },
  },
  {
    id: '2026-11-29c',
    date: '2026-11-29',
    title: { fr: 'Résultats : nouvelle page, plus claire', en: 'Results: new, clearer page' },
    items: {
      fr: ['Page Résultats refaite : chiffres-clés en haut (comptes, abonnés, Reels et vues 24 h, Story CTA faites, viraux, à surveiller) — clique une carte colorée pour filtrer.', 'Deux onglets au lieu de deux tableaux empilés : « Stats Instagram » et « Automatisations ».', 'Tableaux plus lisibles : pastille de couleur par compte, iPhone sous le nom, états et CTA en étiquettes, chiffres alignés, en-tête qui reste visible quand on défile.', 'Posting : pastilles de comptes plus nettes (case à cocher ronde, étiquettes NEW / SETUP / CTA / REEL / WARM au lieu des emojis).'],
      en: ['Results page redone: key figures at the top (accounts, followers, 24 h Reels and views, CTA stories done, viral, to watch) — click a coloured card to filter.', 'Two tabs instead of two stacked tables: “Instagram stats” and “Automations”.', 'More readable tables: a colour dot per account, iPhone under the name, statuses and CTA as tags, aligned figures, header that stays visible while scrolling.', 'Posting: cleaner account chips (round checkbox, NEW / SETUP / CTA / REEL / WARM tags instead of emojis).'],
    },
  },
  {
    id: '2026-11-29b',
    date: '2026-11-29',
    title: { fr: 'iRemoTech et Genjutsu : interface plus soignée', en: 'iRemoTech and Genjutsu: a more polished interface' },
    items: {
      fr: ['Première passe de finition : cartes plus douces avec du relief, étapes numérotées mieux mises en avant, gros bouton « Lancer » plus visible, boutons et lignes qui réagissent au survol et au clic, champs qui s’éclairent quand on tape dedans, iPhone coché marqué d’une barre dorée, résultats verts / rouges dans le suivi.'],
      en: ['First polish pass: softer cards with depth, numbered steps better highlighted, a more visible “Launch” button, buttons and rows that react to hover and click, fields that light up when you type, checked iPhone marked with a gold bar, green / red results in the tracker.'],
    },
  },
  {
    id: '2026-11-29',
    date: '2026-11-29',
    title: { fr: 'Genjutsu : toutes les modèles, pour toute l’agence', en: 'Genjutsu: every model, for the whole agency' },
    items: {
      fr: ['La liste des modèles réunit maintenant celles de TOUS les comptes Higgsfield de l’équipe (avant : seulement celles du premier compte, donc une modèle créée sur un autre compte était invisible). Tout le monde voit la même liste, et n’importe quel compte peut générer avec n’importe quelle modèle.'],
      en: ['The model list now gathers the models of ALL the team’s Higgsfield accounts (before: only the first account’s, so a model created on another account was invisible). Everyone sees the same list, and any account can generate with any model.'],
    },
  },
  {
    id: '2026-11-28d',
    date: '2026-11-28',
    title: { fr: 'Posting : nouvelle barre d’onglets d’Instagram', en: 'Posting: Instagram’s new tab bar' },
    items: {
      fr: ['Certains iPhones ont la nouvelle version d’Instagram (barre « Accueil, Reels, Messages, Recherche, Profil », nom du compte en haut à gauche) : l’onglet Profil et la liste des comptes n’étaient plus trouvés (« Liste des comptes introuvable »). Les deux mises en page sont maintenant reconnues.'],
      en: ['Some iPhones have the new Instagram version (“Home, Reels, Messages, Search, Profile” bar, account name at the top left): the Profile tab and the account list were no longer found (“Account list not found”). Both layouts are now recognised.'],
    },
  },
  {
    id: '2026-11-28c',
    date: '2026-11-28',
    title: { fr: 'Posting : vidéos publiées toujours supprimées', en: 'Posting: posted videos always deleted' },
    items: {
      fr: ['Reels / carrousels : toute vidéo publiée est retirée de la Banque (corbeille, 7 j), originaux compris. Au lancement, les vidéos du pool ou du dossier déjà publiées avant (ancienne version, autre outil) sont aussi mises à la corbeille, pour qu’elles ne bloquent plus le compte de vidéos disponibles.'],
      en: ['Reels / carousels: every posted video is removed from the Bank (trash, 7 days), originals included. At launch, videos of the pool or folder already posted before (old version, other tool) are also trashed so they no longer block the count of available videos.'],
    },
  },
  {
    id: '2026-11-28b',
    date: '2026-11-28',
    title: { fr: 'Banque : supprimer toutes les copies d’un coup', en: 'Bank: delete all copies at once' },
    items: {
      fr: ['Quand tu sélectionnes une pile de copies spoofées, un bouton « Supprimer toutes les copies (N) » supprime toutes ses copies d’un coup (l’original reste).', 'Posting : le pool choisi à la main est relu en base au lancement (les vidéos publiées entre-temps ou mises à la corbeille ne faussent plus le compte), et le message dit combien de vidéos du pool sont déjà publiées.'],
      en: ['When you select a stack of spoofed copies, a “Delete all copies (N)” button deletes all its copies at once (the original stays).', 'Posting: the hand-picked pool is re-read from the database at launch (videos posted meanwhile or trashed no longer skew the count), and the message says how many pool videos are already posted.'],
    },
  },
  {
    id: '2026-11-28',
    date: '2026-11-28',
    title: { fr: 'Choix des vidéos : sélection en glissant', en: 'Video picker: drag to select' },
    items: {
      fr: ['Dans les fenêtres de choix de médias (ex. « Choisir des vidéos à décliner »), reste appuyé sur une vignette et glisse la souris : toutes les vignettes survolées sont cochées (ou décochées si la première l’était), comme dans la Banque.', 'Pareil pour choisir les comptes avant un Posting / Story / setup iRemoTech : reste appuyé sur un compte et glisse sur les autres.', 'Maj + clic : clique un média (ou un compte), puis Maj + clic sur un autre → tout ce qui est entre les deux est coché.'],
      en: ['In media picker windows (e.g. “Choose videos to vary”), hold the mouse on a thumbnail and drag: every thumbnail you pass over is checked (or unchecked if the first one was), like in the Bank.', 'Same for choosing accounts before an iRemoTech Posting / Story / setup: hold on an account and drag over the others.', 'Shift + click: click a media (or an account), then Shift + click another → everything in between is checked.'],
    },
  },
  {
    id: '2026-11-27i',
    date: '2026-11-27',
    title: { fr: 'Posting : compte déconnecté reconnu tout de suite', en: 'Posting: logged-out account recognised right away' },
    items: {
      fr: ['Quand le compte à publier n’est plus dans la liste des comptes de l’iPhone (déconnecté ou banni), ScaleFlow le dit clairement et passe au suivant sans remise au propre par l’IA ni 2e essai (environ 1 min gagnée). Il s’affiche « 🔎 compte introuvable » et ses posts ne comptent plus comme échecs (retirés du total). Il est retiré de la liste ScaleFlow dès la lecture suivante qui le confirme.', 'Journal : « bouton introuvable » remplacé par « non lu à l’écran » quand un autre moyen trouve le bouton (ex. Share par sa couleur bleue) : ce n’était pas une erreur.'],
      en: ['When the account to post with is no longer in the iPhone’s account list (logged out or banned), ScaleFlow says so clearly and moves on without AI cleanup or a 2nd attempt (about 1 min saved). It shows as “🔎 account not found” and its posts no longer count as failures (removed from the total). It is removed from the ScaleFlow list at the next read that confirms it.', 'Log: “button not found” replaced with “not read on screen” when another method finds the button (e.g. Share by its blue colour): it was not an error.'],
    },
  },
  {
    id: '2026-11-27h',
    date: '2026-11-27',
    title: { fr: 'Résultats : iPhones jailbreak retirés', en: 'Results: jailbreak iPhones removed' },
    items: {
      fr: ['Les iPhones jailbreak n’apparaissent plus dans la page Résultats (automatisations et stats Instagram), et leurs comptes ne sont plus lus par HikerAPI.', 'Nouveau menu « Type » dans Téléphones › gérer : marque un iPhone « 🔓 Jailbreak » à la main (partagé avec l’équipe) quand la détection auto s’est trompée.'],
      en: ['Jailbreak iPhones no longer appear on the Results page (automations and Instagram stats), and their accounts are no longer read by HikerAPI.', 'New “Type” menu in Phones › manage: mark an iPhone “🔓 Jailbreak” by hand (shared with the team) when auto-detection got it wrong.'],
    },
  },
  {
    id: '2026-11-27g',
    date: '2026-11-27',
    title: { fr: 'Stats Instagram : beaucoup moins de requêtes HikerAPI', en: 'Instagram stats: far fewer HikerAPI requests' },
    items: {
      fr: ['Un compte dont la lecture des stats échouait était relu à chaque ouverture de page, toutes les 3 h et à chaque détection, sur chaque PC. Il n’est plus retenté qu’une fois toutes les 12 h, et les comptes déjà lus par un collègue aujourd’hui ne sont plus relus (le bouton « Relire les stats » force toujours tout).'],
      en: ['An account whose stats read failed was re-read on every page load, every 3 h and on every detection, on every PC. It is now retried only once every 12 h, and accounts a teammate already read today are no longer re-read (the “Re-read stats” button still forces everything).'],
    },
  },
  {
    id: '2026-11-27f',
    date: '2026-11-27',
    title: { fr: 'Posting un peu plus rapide', en: 'Slightly faster posting' },
    items: {
      fr: ['Le bouton « Next » est maintenant tapé dès la première lecture de l’écran, au lieu de relire deux fois le même écran : quelques secondes gagnées par post, sans rien changer à la sécurité (la page de partage est toujours reconnue avant).'],
      en: ['The “Next” button is now tapped from the first screen read, instead of reading the same screen twice more: a few seconds saved per post, with no change to safety (the share page is still recognised first).'],
    },
  },
  {
    id: '2026-11-27e',
    date: '2026-11-27',
    title: { fr: 'Banque : plus de médias fantômes', en: 'Bank: no more ghost media' },
    items: {
      fr: ['Les médias « fantômes » (la ligne existe mais le fichier n’est plus dans le stockage — supprimés, ou restaurés depuis une sauvegarde sans leur fichier) sont détectés automatiquement : retirés de la Banque et des lancements (Posting, Story, flows), et mis à la corbeille. Ils ne peuvent plus faire rater un post.'],
      en: ['“Ghost” media (the row exists but the file is no longer in storage — deleted, or restored from a backup without their file) are detected automatically: removed from the Bank and from runs (Posting, Story, flows), and moved to the trash. They can no longer make a post fail.'],
    },
  },
  {
    id: '2026-11-27d',
    date: '2026-11-27',
    title: { fr: 'Posting : correctif important (Reel publié sans légende)', en: 'Posting: important fix (Reel posted without caption)' },
    items: {
      fr: ['Quand la page de partage s’ouvrait sans que le mot « caption » soit lu, le script cherchait encore « Next » et touchait le bouton bleu du bas, qui est « Share » : le Reel partait sans légende, puis était retenté. La page de partage est maintenant reconnue à ses lignes (Tag people, Add location, Save draft) : la légende est tapée, et à partir de cette page un échec n’est plus jamais retenté.', 'Vidéo dont le fichier n’existe plus dans la Banque : remplacée automatiquement par une autre du dossier (jamais publiée par ce compte) au lieu de rater le post.'],
      en: ['When the share page opened without the word “caption” being read, the script still looked for “Next” and tapped the blue bottom button, which is “Share”: the Reel went out without a caption, then was retried. The share page is now recognised by its rows (Tag people, Add location, Save draft): the caption is typed, and from this page a failure is never retried.', 'Video whose file no longer exists in the Bank: automatically replaced with another one from the folder (never posted by this account) instead of failing the post.'],
    },
  },
  {
    id: '2026-11-27c',
    date: '2026-11-27',
    title: { fr: 'Stats Instagram : date du dernier post', en: 'Instagram stats: date of the last post' },
    items: {
      fr: ['Colonne « Dernier post » pour chaque compte (Reel le plus récent vu sur Instagram ou publié par ScaleFlow) : vert < 24 h, jaune < 48 h, rouge au-delà ; filtre « ⏰ Pas de post depuis 48 h » et tri « dernier post (le plus ancien d’abord) ».', 'Les lignes des nouveaux comptes (< 3 j) sont teintées en bleu avec un trait bleu à gauche, pour les repérer d’un coup d’œil.', 'Stats Instagram rangées à part dans l’agence : un ScaleFlow resté sur une ancienne version (autre PC / onglet) ne peut plus les effacer ; les lectures de chacun s’additionnent au lieu de s’écraser.'],
      en: ['“Last post” column for each account (most recent Reel seen on Instagram or posted by ScaleFlow): green < 24 h, yellow < 48 h, red beyond; “⏰ No post for 48 h” filter and “last post (oldest first)” sort.', 'Rows of new accounts (< 3 d) are tinted blue with a blue bar on the left, to spot them at a glance.', 'Instagram stats stored separately in the agency: a ScaleFlow left on an old version (other PC / tab) can no longer erase them; everyone’s reads add up instead of overwriting each other.'],
    },
  },
  {
    id: '2026-11-27b',
    date: '2026-11-27',
    title: { fr: 'iRemoTech : iPhone dont l’écran ne répond plus', en: 'iRemoTech: iPhone whose screen no longer responds' },
    items: {
      fr: ['Au début de chaque lancement, ScaleFlow vérifie que l’écran de chaque iPhone répond aux touches (un glissement sur l’accueil doit changer de page). Sinon : nouveau recalibrage, puis l’iPhone est sauté avec un message clair (« à faire vérifier par iRemoTech ») au lieu de rater chaque compte un par un.'],
      en: ['At the start of every run, ScaleFlow checks that each iPhone’s screen responds to touches (a swipe on the home screen must change page). Otherwise: new calibration, then the iPhone is skipped with a clear message (“have iRemoTech check it”) instead of failing every account one by one.'],
    },
  },
  {
    id: '2026-11-27',
    date: '2026-11-27',
    title: { fr: 'iRemoTech : stats Instagram de chaque compte', en: 'iRemoTech: Instagram stats of every account' },
    items: {
      fr: ['Résultats › 📈 Stats Instagram : pour chaque compte iRemoTech, abonnés / abonnements, Reels publiés ces 24 h et leurs vues, Story CTA en ligne (avec ou sans lien), lien vers le profil.', '🚀 Les comptes avec un Reel à 5 000 vues ou plus publié ces 48 h passent en haut, surlignés, avec le lien du Reel (badge « 🚀 Nk » aussi dans la sélection des lancements).', 'Relues automatiquement une fois par jour et après chaque détection des comptes sur les iPhones (bouton « Relire les stats maintenant » pour forcer), partagées avec toute l’agence.', 'Filtres des stats : Story CTA pas faite / faite, 0 Reel aujourd’hui / Reels postés aujourd’hui, 🚀 viraux, pas relus — combinables avec l’iPhone et la recherche, plus le tri (vues, abonnés, Reels, iPhone, compte). La Story CTA et les Reels publiés par ScaleFlow comptent aussi.', 'Colonne « État » de chaque compte : 🔴 introuvable (suspendu / banni / renommé), 🟠 compte privé, 🟠 portée en chute (shadowban possible), 🟡 portée très faible, 🟢 OK — et filtre « ⚠ Compte à surveiller ».', 'Story CTA détectée par son sticker lien (avant : toujours « Story sans lien ») ; filtres « 📷 Story sans lien » et « 🆕 Nouveaux comptes » ; les comptes de moins de 3 jours sont marqués NEW et jamais « à surveiller » pour une portée faible.'],
      en: ['Results › 📈 Instagram stats: for every iRemoTech account, followers / following, Reels posted in the last 24 h and their views, live CTA Story (with or without link), link to the profile.', '🚀 Accounts with a Reel at 5,000 views or more posted in the last 48 h go to the top, highlighted, with the Reel link (“🚀 Nk” badge also in the run selection).', 'Read automatically once a day and after every account detection on the iPhones (“Read the stats now” button to force), shared with the whole agency.', 'Stats filters: CTA Story not done / done, 0 Reel today / Reels posted today, 🚀 viral, not read — combinable with the iPhone and the search, plus sorting (views, followers, Reels, iPhone, account). CTA Stories and Reels posted by ScaleFlow count too.', '“Status” column for each account: 🔴 not found (suspended / banned / renamed), 🟠 private account, 🟠 reach dropping (possible shadowban), 🟡 very low reach, 🟢 OK — and an “⚠ Account to watch” filter.', 'CTA Story detected by its link sticker (before: always “Story without link”); “📷 Story without link” and “🆕 New accounts” filters; accounts under 3 days old are marked NEW and never “to watch” for low reach.'],
    },
  },
  {
    id: '2026-11-26l',
    date: '2026-11-26',
    title: { fr: 'Story CTA fiabilisée', en: 'CTA Story made reliable' },
    items: {
      fr: ['Story CTA : le tiroir des stickers est reconnu même quand il s’ouvre à mi-hauteur, et les résultats de la recherche « link » sont attendus jusqu’à ~10 s (réseau lent juste après le mode avion).', 'Story CTA : alertes iOS caméra / micro acceptées pendant l’ouverture de la galerie (l’IA les refusait), et plus de tap à l’aveugle quand la galerie n’est pas affichée.', 'Alerte iOS « iMessage / FaceTime » refusée automatiquement ; l’app Téléphone ouverte à la place d’Instagram est reconnue (retour par l’icône).'],
      en: ['CTA Story: the stickers tray is recognised even when it opens half-height, and the “link” search results are awaited up to ~10 s (slow network right after airplane mode).', 'CTA Story: iOS camera / microphone alerts accepted while opening the gallery (the AI declined them), and no more blind tap when the gallery is not shown.', 'iOS “iMessage / FaceTime” alert declined automatically; the Phone app opened instead of Instagram is recognised (back through the icon).'],
    },
  },
  {
    id: '2026-11-26k',
    date: '2026-11-26',
    title: { fr: 'iRemoTech : Claude + 2e essai après chaque échec', en: 'iRemoTech: Claude + 2nd attempt after every failure' },
    items: {
      fr: ['Dès qu’une automatisation échoue (compte non atteint, post / Story / carrousel raté, setup photo ou bio raté, warm-up), Claude remet l’écran au propre sans rien publier, Instagram est rouvert sur le compte et l’action est retentée une fois.', 'Sécurité : un post n’est JAMAIS retenté si le bouton Share (ou la flèche de la Story) a déjà été touché — pas de double publication.', 'Setup : au 2e essai, seule la partie ratée (photo ou bio) est refaite.', 'Setup : après la photo, retour à « Edit profile » fiabilisé (plus de « photo ✓ · bio ✗ » parce que le script quittait la page).'],
      en: ['As soon as an automation fails (account not reached, failed post / Story / carousel, failed setup picture or bio, warm-up), Claude cleans up the screen without publishing anything, Instagram is reopened on the account and the action is retried once.', 'Safety: a post is NEVER retried if the Share button (or the Story arrow) was already tapped — no double post.', 'Setup: on the 2nd attempt, only the failed part (picture or bio) is redone.', 'Setup: after the picture, return to “Edit profile” made reliable (no more “picture ✓ · bio ✗” because the script left the page).'],
    },
  },
  {
    id: '2026-11-26j',
    date: '2026-11-26',
    title: { fr: 'Setup compte fiabilisé', en: 'Account setup made reliable' },
    items: {
      fr: ['Setup compte : la liste des comptes restée ouverte est refermée par un glissement (le tap en haut la rouvrait) et la page « Edit profile » est vérifiée par ses champs avant de toucher à la photo ou à la bio.', 'Photo de profil des comptes récents (« Complete your profile ») : plus de faux « toujours grise » (la photo était cherchée au mauvais endroit).', 'Plus de faux « Apple Music » quand l’écran d’accueil (icône Music) est encore affiché.', 'Setup compte : Claude prend maintenant le relais quand la page « Edit profile », la galerie de la photo ou la ligne « Bio » ne sont pas trouvées (jamais « Remove current picture »).'],
      en: ['Account setup: an account list left open is closed with a swipe (the tap at the top reopened it) and the “Edit profile” page is checked by its fields before touching the picture or the bio.', 'Profile picture of recent accounts (“Complete your profile”): no more false “still grey” (the picture was checked at the wrong place).', 'No more false “Apple Music” while the home screen (Music icon) is still shown.', 'Account setup: Claude now takes over when the “Edit profile” page, the picture gallery or the “Bio” line is not found (never “Remove current picture”).'],
    },
  },
  {
    id: '2026-11-26i',
    date: '2026-11-26',
    title: { fr: 'Posting Reels : pub « Edits » et galerie', en: 'Reels posting: “Edits” ad and gallery' },
    items: {
      fr: ['La pub « Edits: Video Editor » d’Instagram posée sur l’éditeur est fermée automatiquement (jamais « Get » ni l’App Store) — elle faisait abandonner le post.', 'Revenu sur la galerie « New reel » au lieu de l’éditeur : la vidéo est retapée au lieu de taper « Next » à l’aveugle.', 'Capture d’écran ratée au début d’un Reel (iRemoTech saturé) : nouvelle série d’essais avant d’abandonner le post.', 'Centre de contrôle resté ouvert après le mode avion de secours : refermé automatiquement (il bloquait l’ouverture d’Instagram et son widget « Music » était pris pour Apple Music).', 'Mode avion refusé par iRemoTech : réessayé jusqu’à 6 fois (~1 min, chaque essai noté dans le journal) avant de passer par le Centre de contrôle.', 'Posting : le scroll entre deux posts du même compte affiche maintenant son résumé dans le journal (reels vus, likes, Instagram resté ouvert).', 'Instagram fermé tout seul en plein post : reconnu (écran d’accueil), post abandonné proprement au lieu de taper à l’aveugle sur les icônes.', 'Localisation New York : « New York, NY » accepté (abréviations d’État pour toutes les villes US).', 'Envoi de la vidéo sur l’iPhone : 3 essais au lieu de 2, et la vraie raison dans le journal (fichier absent de la Banque, ou refus d’iRemoTech avec son code).', 'Page Résultats vide : les résultats n’étaient pas enregistrés (type refusé par la base) — corrigé, ils s’enregistrent à partir de maintenant.'],
      en: ['Instagram’s “Edits: Video Editor” ad shown over the editor is closed automatically (never “Get” or the App Store) — it made the post fail.', 'Back on the “New reel” gallery instead of the editor: the video is tapped again instead of tapping “Next” blindly.', 'Failed screenshot at the start of a Reel (iRemoTech busy): a new round of attempts before giving up the post.', 'Control Center left open after the fallback airplane mode: closed automatically (it blocked opening Instagram and its “Music” widget was mistaken for Apple Music).', 'Airplane mode refused by iRemoTech: retried up to 6 times (~1 min, each attempt logged) before going through Control Center.', 'Posting: the scroll between two posts of the same account now shows its summary in the log (reels watched, likes, Instagram kept open).', 'Instagram closed by itself mid-post: recognised (home screen), post abandoned cleanly instead of tapping blindly on icons.', 'New York location: “New York, NY” accepted (state abbreviations for all US cities).', 'Sending the video to the iPhone: 3 attempts instead of 2, and the real reason in the log (file missing from the Bank, or iRemoTech refusal with its code).', 'Empty Results page: results were not saved (type refused by the database) — fixed, they are saved from now on.'],
    },
  },
  {
    id: '2026-11-26h',
    date: '2026-11-26',
    title: { fr: 'iRemoTech : état de chaque compte dans les sélections', en: 'iRemoTech: each account’s status in the selections' },
    items: {
      fr: ['Sur chaque compte, dans la sélection de TOUS les lancements (Posting, Story CTA, carrousel, setup, warm-up) : 🪪✓ = setup fait, 🔗 CTA = Story CTA publiée ces dernières 24 h, 🎬 N = Reels publiés ces 24 h, 🖼 N = carrousels, 🔥 = warm-up fait, ⚠ = échec récent (détail au survol et dans Résultats).', 'Scan des comptes : « Tout scanner » et le scan automatique lancent TOUS les iPhones en même temps (un seul scan à la fois par iPhone), au lieu d’un iPhone après l’autre.'],
      en: ['On every account, in the selection of ALL runs (Posting, CTA Story, carousel, setup, warm-up): 🪪✓ = setup done, 🔗 CTA = CTA Story posted in the last 24 h, 🎬 N = Reels posted in the last 24 h, 🖼 N = carousels, 🔥 = warm-up done, ⚠ = recent failure (details on hover and in Results).', 'Account scan: “Scan all” and the automatic scan run ALL iPhones at the same time (one scan at a time per iPhone), instead of one iPhone after another.'],
    },
  },
  {
    id: '2026-11-26g',
    date: '2026-11-26',
    title: { fr: 'iRemoTech : raccourci qui ouvre Apple Music', en: 'iRemoTech: shortcut opening Apple Music' },
    items: {
      fr: ['Chaque ouverture directe d’Instagram par iRemoTech (accueil, Profil, galerie Reel, caméra Story) est maintenant vérifiée : si le raccourci de l’iPhone ouvre Apple Music, ScaleFlow revient sur Instagram par son icône et utilise l’icône pour cet iPhone pendant 24 h (plus de compte « non atteint » à cause d’Apple Music).'],
      en: ['Every direct Instagram opening by iRemoTech (home, Profile, Reel gallery, Story camera) is now checked: if the iPhone’s shortcut opens Apple Music, ScaleFlow goes back to Instagram from its icon and uses the icon for that iPhone for 24 h (no more account “not reached” because of Apple Music).'],
    },
  },
  {
    id: '2026-11-26f',
    date: '2026-11-26',
    title: { fr: 'iRemoTech : page Résultats', en: 'iRemoTech: Results page' },
    items: {
      fr: ['Nouvelle page iRemoTech › Résultats : pour chaque compte, le nombre de Reels publiés, de Story CTA, de carrousels, de setups et de warm-ups réussis (✓) ou ratés (✗, raison au survol), avec la date du dernier succès et un badge « Story aujourd’hui ». Filtres par période (aujourd’hui, 7, 30, 90 jours), par iPhone et par compte. Partagée avec toute l’agence ; les résultats s’enregistrent à partir de maintenant.'],
      en: ['New iRemoTech › Results page: for each account, the number of Reels posted, CTA Stories, carousels, setups and warm-ups that succeeded (✓) or failed (✗, reason on hover), with the date of the last success and a “Story today” badge. Filters by period (today, 7, 30, 90 days), iPhone and account. Shared with the whole agency; results are recorded from now on.'],
    },
  },
  {
    id: '2026-11-26e',
    date: '2026-11-26',
    title: { fr: 'iRemoTech : Apple Music ouvert à la place d’Instagram', en: 'iRemoTech: Apple Music opened instead of Instagram' },
    items: {
      fr: ['Quand le raccourci iRemoTech d’un iPhone ouvre Apple Music au lieu d’Instagram, c’est maintenant détecté (écran surveillé ~10 s au lieu d’un seul contrôle) et Instagram est rouvert par son icône — avant, le compte était déclaré « non atteint » et tous ses posts sautés.', 'Fenêtre « Update on your original audio » : ScaleFlow tape maintenant le gros bouton bleu « Share » (et plus le lien « Turn off and share » juste dessous, qui ne publiait pas) ; une fois la fenêtre validée, le Share de la page n’est plus jamais retapé (anti double publication).', '« Annuler » / « Arrêter » un lancement iRemoTech arrête maintenant les iPhones tout de suite (plus aucune action envoyée), au lieu d’attendre que chaque iPhone finisse son étape.'],
      en: ['When an iPhone’s iRemoTech shortcut opens Apple Music instead of Instagram, it is now detected (screen watched ~10 s instead of a single check) and Instagram is reopened from its icon — before, the account was marked “not reached” and all its posts skipped.', '“Update on your original audio” sheet: ScaleFlow now taps the big blue “Share” button (no longer the “Turn off and share” link just below, which did not publish); once the sheet is confirmed, the page Share is never tapped again (no double post).', '“Cancel” / “Stop” on an iRemoTech run now stops the iPhones right away (no more actions sent), instead of waiting for each iPhone to finish its step.'],
    },
  },
  {
    id: '2026-11-26d',
    date: '2026-11-26',
    title: { fr: 'Posting : fenêtre « original audio » fiabilisée', en: 'Posting: “original audio” sheet made reliable' },
    items: {
      fr: ['Fenêtre « Update on your original audio » après Share : son bouton Share est trouvé par son texte, l’IA prend le relais s’il le faut, et le Share de la page n’est JAMAIS retapé tant que la fenêtre est là (plus de risque de double publication).'],
      en: ['“Update on your original audio” sheet after Share: its Share button is found by its text, the AI takes over if needed, and the page Share is NEVER tapped again while the sheet is shown (no more double-post risk).'],
    },
  },
  {
    id: '2026-11-26c',
    date: '2026-11-26',
    title: { fr: 'iRemoTech : relancer les échecs', en: 'iRemoTech: retry failures' },
    items: {
      fr: ['Automatisations iRemoTech : quand le script tombe sur un écran inconnu ou une erreur, c’est maintenant CLAUDE qui prend le relais (il voit la capture d’écran et choisit un bouton lu à l’écran, avec les mêmes interdits : jamais Allow contacts/notifs, Follow, Delete, Log out, achat…) ; Groq reste en secours. Il intervient aussi aux étapes du posting / de la Story qui échouent (galerie, écran de légende, tiroir des stickers, écran « Add link ») pour récupérer l’étape avant d’abandonner le post.', 'iRemoTech : Instagram est FERMÉ par l’App Switcher (sa carte repérée par son nom) avant chaque changement de compte (mode avion) et après un échec ; entre deux actions réussies sur le même compte (post → warm-up → post…), il reste ouvert.', 'iRemoTech : liste des comptes ouverte en tapant le NOM repéré à l’écran (plus la bannière « 0 of 8 steps complete » juste dessous) ; page des étapes ouverte par erreur refermée.', 'iRemoTech : feuille « Introducing instants » fermée (« Not now ») à n’importe quel moment de n’importe quelle automatisation, dès qu’elle apparaît.', 'iRemoTech : écran « We removed your story » (Story supprimée par Instagram) fermé automatiquement, et signalé dans le journal.', 'iRemoTech : « 📋 Copier le journal » disponible à tout moment (même pendant un lancement) et sur le journal des sessions serveur.', 'Spoofer en copies : journal ligne par ligne (une ligne par copie, ✓ / ✗ avec la raison) et bouton « Copier le journal ».', 'Spoofer en copies : un original dont le fichier n’existe plus dans le stockage est reconnu (« original cassé »), ses copies sont sautées et la liste des originaux cassés s’affiche à la fin.', 'Badge NEW retirable avec le bouton « Pas nouveaux (cochés) », et « Remettre NEW (cochés) » pour annuler (un clic sur le badge coche le compte, comme avant).', 'Pendant chaque automatisation (Posting, Story CTA, setup, warm-up…), la liste des comptes ouverte pour changer de compte est lue au passage : comptes mis à jour partout sans scan (un compte disparu n’est retiré qu’après 2 lectures identiques).', 'Comptes iRemoTech : UNE seule liste partout — la lecture la plus récente de chaque iPhone (scan iRemoTech ou lecture à l’écran) met à jour l’onglet Comptes IG ET le Posting, la Story, le warm-up, le setup ; un compte non détecté est retiré partout.', 'Scan des comptes quand tu veux : si iRemoTech refuse (« scanné trop récemment »), ScaleFlow lit les comptes directement à l’écran de l’iPhone (Profil › liste des comptes) — la liste affichée est celle des comptes vraiment connectés sur le téléphone.', 'Comptes iRemoTech : nombre de jours depuis lequel chaque compte est connecté sur son iPhone (« 12 j », ou « ≥ 9 j » quand seule la date minimale est connue), dans la sélection de tous les lancements et dans l’onglet Comptes.', 'Story CTA : feuille « Also share to » après le partage fermée par la large barre « Done » en bas (vérifiée, jamais « Send » ni « Share »).', 'Âge des comptes (🆕 < 1 j / < 3 j / < 7 j) dans la sélection de TOUS les lancements (Posting, Story, carrousel, warm-up, setup) : basé sur la vraie date de création par ScaleFlow ou d’apparition sur l’iPhone (historique des lectures iRemoTech), containers compris ; un clic coche exactement ces comptes.', 'Caméra Story bloquée par « Allow Instagram to access your camera and microphone · Open settings » (accès refusé auparavant) : ScaleFlow ouvre les Réglages iOS, active Camera et Microphone pour Instagram, puis revient.', 'Bouton « 🔁 Relancer les N échec(s) » à la fin d’un lancement (Posting Reels, carrousel, Story CTA, Setup compte) : relance SEULEMENT les comptes qui ont échoué, avec les mêmes réglages.'],
      en: ['iRemoTech automations: when the script hits an unknown screen or an error, CLAUDE now takes over (it sees the screenshot and picks a button read on screen, with the same bans: never Allow contacts/notifications, Follow, Delete, Log out, purchase…); Groq remains the fallback. It also steps in at posting / Story steps that fail (gallery, caption screen, stickers tray, “Add link” screen) to recover the step before giving up the post.', 'iRemoTech: Instagram is CLOSED via the App Switcher (its card found by name) before every account change (airplane mode) and after a failure; between two successful actions on the same account (post → warm-up → post…), it stays open.', 'iRemoTech: account list opened by tapping the NAME found on screen (no longer the “0 of 8 steps complete” banner just below); steps page opened by mistake closed.', 'iRemoTech: “Introducing instants” sheet closed (“Not now”) at any moment of any automation, as soon as it appears.', 'iRemoTech: “We removed your story” screen (Story removed by Instagram) closed automatically, and flagged in the log.', 'iRemoTech: “📋 Copy log” available at any time (even during a run) and on the server sessions log.', 'Spoof into copies: line-by-line log (one line per copy, ✓ / ✗ with the reason) and “Copy log” button.', 'Spoof into copies: an original whose file no longer exists in storage is recognised (“broken original”), its copies are skipped and the list of broken originals is shown at the end.', 'NEW badge removable with the “Not new (selected)” button, and “Restore NEW (selected)” to undo (clicking the badge selects the account, as before).', 'During every automation (Posting, CTA Story, setup, warm-up…), the account list opened to switch accounts is read along the way: accounts updated everywhere without a scan (a missing account is only removed after 2 identical readings).', 'iRemoTech accounts: ONE list everywhere — the most recent reading of each iPhone (iRemoTech scan or on-screen reading) updates the IG Accounts tab AND Posting, Story, warm-up, setup; an undetected account is removed everywhere.', 'Scan accounts whenever you want: if iRemoTech refuses (“scanned too recently”), ScaleFlow reads the accounts directly on the iPhone screen (Profile › account list) — the list shown is the accounts really logged in on the phone.', 'iRemoTech accounts: number of days each account has been logged in on its iPhone (“12 d”, or “≥ 9 d” when only the minimum date is known), in the selection of every run and in the Accounts tab.', 'CTA Story: “Also share to” sheet after sharing closed with the wide “Done” bar at the bottom (checked, never “Send” or “Share”).', 'Account age (🆕 < 1 d / < 3 d / < 7 d) in the selection of ALL runs (Posting, Story, carousel, warm-up, setup): based on the real creation date by ScaleFlow or the date it appeared on the iPhone (iRemoTech scan history), containers included; one click selects exactly those accounts.', 'Story camera blocked by “Allow Instagram to access your camera and microphone · Open settings” (access denied earlier): ScaleFlow opens iOS Settings, enables Camera and Microphone for Instagram, then comes back.', '“🔁 Retry the N failure(s)” button at the end of a run (Reels posting, carousel, CTA Story, account setup): relaunches ONLY the accounts that failed, with the same settings.'],
    },
  },
  {
    id: '2026-11-26b',
    date: '2026-11-26',
    title: { fr: 'Nouveaux prompts : bios et descriptions', en: 'New prompts: bios and captions' },
    items: {
      fr: [
        'Bios (FR / US / DE) : identité toujours féminine, « first-year student » au lieu de « freshman » (US).',
        'Descriptions de Reels (FR / US / DE) : écrites directement pour chaque marché, hashtags limités à la liste du marché (US : + #viral #explore #fyp autorisés).',
        'La réserve de descriptions déjà générées est renouvelée dès qu’un prompt change (plus d’anciens hashtags).',
      ],
      en: [
        'Bios (FR / US / DE): always a female identity, “first-year student” instead of “freshman” (US).',
        'Reel captions (FR / US / DE): written directly for each market, hashtags limited to the market’s list (US: #viral #explore #fyp also allowed).',
        'The reserve of already generated captions is renewed as soon as a prompt changes (no more old hashtags).',
      ],
    },
  },
  {
    id: '2026-11-26',
    date: '2026-11-26',
    title: { fr: 'Story CTA : nouvelle IP à chaque compte et corrections', en: 'CTA Story: new IP for every account and fixes' },
    items: {
      fr: [
        'Story CTA : nouvelle IP (mode avion) avant CHAQUE compte, toujours — plus désactivable.',
        'Mode avion vérifié à l’écran : s’il ne s’active pas, l’ordre est renvoyé puis passé par le Centre de contrôle.',
        'Bouton gris AssistiveTouch rangé à gauche dans l’éditeur de Story (il recouvrait l’icône sticker et ouvrait le sélecteur d’apps).',
        'Lien du sticker jamais tapé deux fois ; sticker avec emoji bien reconnu en bas à droite ; plus d’attente inutile du bouton Done.',
        'Banque › Corbeille : « Tout restaurer dans » un dossier au choix (ou un nouveau dossier) au lieu du dossier d’origine.',
        'Banque : les compteurs Tout / Vidéos / Images / Sons affichent ceux du dossier ouvert (plus ceux de toute la banque).',
        'Corbeille : filtres « Supprimés le » / « Ajoutés le » (par jour) — les boutons restaurer / vider n’agissent que sur ce qui est filtré.',
        'Banque › Déplacer / Dupliquer : depuis « Médias », les dossiers des banques des modèles sont proposés directement (et la banque principale depuis une modèle).',
        'Descriptions, bios et textes CTA générés par Claude (API Anthropic) quand la clé est configurée sur le serveur (variable Vercel ANTHROPIC_API_KEY) ; Groq reste en secours.',
        'Spoof (Banque « Spoofer en copies », Genjutsu, re-spoof automatique de la Story CTA) : le serveur a 5 min au lieu de 60 s pour une vidéo (fini les erreurs 504 « traitement serveur trop long »), et une copie qui échoue par délai est relancée 2 fois automatiquement ; « Spoofer en copies » traite 8 copies en même temps au lieu de 3.',
        'iRemoTech : le scan des comptes passe UN iPhone à la fois (« Tout scanner », scan automatique 12 h, « Détecter ») — chaque scan attend la fin du précédent, avec l’iPhone en cours affiché ; un iPhone scanné il y a peu (« ran too recently ») est compté « déjà à jour » au lieu d’une erreur.',
        'iRemoTech : âge des comptes (ajoutés sur l’iPhone il y a < 1 j, < 3 j, < 7 j) — pastille sur chaque compte, et boutons « Comptes ajoutés » qui cochent exactement ces comptes (ou ceux de + de 7 j) avant de lancer.',
        'Story CTA : photos ET vidéos (dossier de la Banque ou bouton « + Ajouter des vidéos » au pool) ; « Métadonnées uniques » aussi pour les vidéos (métadonnées d’iPhone réécrites, sans réencodage).',
      ],
      en: [
        'CTA Story: new IP (airplane mode) before EVERY account, always — can no longer be turned off.',
        'Airplane mode checked on screen: if it does not turn on, the command is resent, then done through Control Center.',
        'Grey AssistiveTouch button moved to the left in the Story editor (it covered the sticker icon and opened the app switcher).',
        'Sticker link never typed twice; sticker with emoji correctly detected bottom right; no more useless wait for the Done button.',
        'Bank › Trash: “Restore everything into” a folder of your choice (or a new folder) instead of the original folder.',
        'Bank: the All / Videos / Images / Sounds counters show the open folder’s numbers (not the whole bank’s).',
        'Trash: “Deleted on” / “Added on” day filters — restore / empty buttons only act on what is filtered.',
        'Bank › Move / Duplicate: from “Media”, the models’ bank folders are offered directly (and the main bank from a model).',
        'Captions, bios and CTA texts generated by Claude (Anthropic API) when the key is set on the server (Vercel variable ANTHROPIC_API_KEY); Groq remains the fallback.',
        'Spoof (Bank “Spoof into copies”, Genjutsu, CTA Story auto re-spoof): the server gets 5 min instead of 60 s for a video (no more 504 “server processing took too long” errors), and a copy that times out is retried twice automatically; “Spoof into copies” processes 8 copies at once instead of 3.',
        'iRemoTech: the account scan runs ONE iPhone at a time (“Scan all”, 12 h auto-scan, “Detect”) — each scan waits for the previous one to finish, with the current iPhone shown; an iPhone scanned shortly before (“ran too recently”) counts as “already up to date” instead of an error.',
        'iRemoTech: account age (added to the iPhone < 1 d, < 3 d, < 7 d ago) — badge on each account, and “Accounts added” buttons that select exactly those accounts (or the 7+ day ones) before launching.',
        'CTA Story: photos AND videos (Bank folder or “+ Add videos” button for the pool); “Unique metadata” also for videos (iPhone metadata rewritten, no re-encoding).',
      ],
    },
  },
  {
    id: '2026-11-25zh',
    date: '2026-11-25',
    title: { fr: 'Genjutsu depuis la Banque, Téléchargeur Insta par type', en: 'Genjutsu from the Bank, Insta downloader by type' },
    items: {
      fr: ['Genjutsu : bouton « Choisir dans la Banque » pour prendre les vidéos dans la banque principale ou celle d’une modèle (ex. Veille).', 'Téléchargeur Insta : tu choisis séparément le dossier de la Banque où vont les Reels et celui où vont les photos (banque principale ou banque d’une modèle, ou nouveau dossier) — réglage enregistré pour toute l’agence.'],
      en: ['Genjutsu: “Pick from the Bank” button to take videos from the main bank or a model’s bank (e.g. Veille).', 'Insta downloader: choose separately the Bank folder for Reels and the one for photos (main bank or a model’s bank, or a new folder) — saved for the whole agency.'],
    },
  },
  {
    id: '2026-11-25zg',
    date: '2026-11-25',
    title: { fr: 'iRemoTech : corrections du test sur 5 iPhones', en: 'iRemoTech: fixes from the 5-iPhone test' },
    items: {
      fr: [
        'Ancien brouillon de Reel rouvert par Instagram (après un post interrompu) : abandonné automatiquement (« Start new video » / Discard, jamais « Continue » ni « Save draft ») — il ne peut plus être publié à la place de la nouvelle vidéo.',
        'Bouton gris AssistiveTouch d’iOS rangé contre le bord droit dès qu’il peut gêner : posé à gauche, il recevait le tap sur la ville de la localisation et ouvrait le sélecteur d’apps.',
        'Localisation : la ville est tapée au milieu de sa ligne, jamais au bord.',
        'Page de partage reconnue même défilée (« Tag people », « Audience », « Save draft »).', 'Ouverture d’Instagram après le mode avion : l’ordre est réessayé si iRemoTech le refuse, Instagram déjà ouvert est reconnu (plus de recherche de l’icône par-dessus), feuille « Introducing instants » fermée (Not now).',
      ],
      en: [
        'Old Reel draft reopened by Instagram (after an interrupted post): discarded automatically (“Start new video” / Discard, never “Continue” or “Save draft”) — it can no longer be posted instead of the new video.',
        'iOS grey AssistiveTouch button parked on the right edge as soon as it can get in the way: on the left it received the location city tap and opened the app switcher.',
        'Location: the city is tapped in the middle of its row, never at the edge.',
        'Share page recognised even when scrolled (“Tag people”, “Audience”, “Save draft”).', 'Opening Instagram after airplane mode: the command is retried if iRemoTech refuses it, an already-open Instagram is recognised (no more icon search on top of it), “Introducing instants” sheet closed (Not now).',
      ],
    },
  },
  {
    id: '2026-11-25zf',
    date: '2026-11-25',
    title: { fr: 'iRemoTech : Story CTA sans le « + »', en: 'iRemoTech: Story CTA without the “+”' },
    items: {
      fr: ['La Story CTA ouvre maintenant la caméra Story DIRECTEMENT (commande iRemoTech), puis la galerie « Add to story » par la vignette — plus de passage par le +, la feuille Create ni la barre des modes. Le + reste en secours. Testé en vrai.'],
      en: ['The Story CTA now opens the Story camera DIRECTLY (iRemoTech command), then the “Add to story” gallery via the thumbnail — no more +, Create sheet or mode bar. The + stays as a fallback. Tested for real.'],
    },
  },
  {
    id: '2026-11-25ze',
    date: '2026-11-25',
    title: { fr: 'Publié = retiré de la Banque', en: 'Posted = removed from the Bank' },
    items: {
      fr: ['iRemoTech : une vidéo ou une photo publiée (Reel, carrousel, Story CTA) est maintenant retirée de la Banque par défaut. Elle part à la corbeille (récupérable 7 jours) au lieu d’être effacée définitivement. Décochable dans le Posting.'],
      en: ['iRemoTech: a posted video or photo (Reel, carousel, Story CTA) is now removed from the Bank by default. It goes to the trash (recoverable for 7 days) instead of being erased for good. Can be unticked in Posting.'],
    },
  },
  {
    id: '2026-11-25zd',
    date: '2026-11-25',
    title: { fr: 'Story CTA : jamais l’original d’une photo spoofée', en: 'Story CTA: never the original of a spoofed photo' },
    items: {
      fr: ['Quand une photo a été « Spoofée en copies », la Story CTA ne publie que ses copies, jamais l’original — même quand toutes les copies ont été utilisées. L’original reste dans la Banque comme source.', 'Chaque copie publiée en Story CTA est consommée (corbeille, récupérable 7 jours) : le badge « N copies » baisse, et quand la dernière copie d’une photo est publiée, ScaleFlow refait automatiquement de nouvelles copies spoofées à partir de l’original (même dossier, GPS du marché du compte).'],
      en: ['When a photo has been “Spoofed into copies”, the Story CTA only posts its copies, never the original — even once every copy has been used. The original stays in the Bank as the source.', 'Each copy posted as a Story CTA is used up (trash, recoverable 7 days): the “N copies” badge goes down, and when a photo’s last copy is posted, ScaleFlow automatically makes new spoofed copies from the original (same folder, GPS of the account’s market).'],
    },
  },
  {
    id: '2026-11-25zc',
    date: '2026-11-25',
    title: { fr: 'Choix de la modèle et du dossier partout', en: 'Model and folder choice everywhere' },
    items: {
      fr: [
        'Genjutsu › « Changer » le dossier : la fenêtre s’affichait hors de l’écran (fond assombri seul) — corrigé. Les banques des modèles (Modèle 1, Modèle 2…) et leurs dossiers sont listées en premier.',
        'Sélecteur de médias de tous les outils : deux menus « Banque » (Banque principale ou une modèle, groupées par marché) puis « Dossier » de cette banque.',
        'Téléchargeur Insta : un lien déjà téléchargé ces 30 derniers jours n’est pas retéléchargé (doublon évité, pour toute l’équipe).',
      ],
      en: [
        'Genjutsu › “Change” folder: the window opened off screen (dimmed background only) — fixed. Model banks (Modèle 1, Modèle 2…) and their folders are listed first.',
        'Media picker of every tool: two menus “Bank” (main bank or a model, grouped by market) then “Folder” of that bank.',
        'Insta downloader: a link already downloaded in the last 30 days is not downloaded again (duplicate avoided, for the whole team).',
      ],
    },
  },
  {
    id: '2026-11-25zb',
    date: '2026-11-25',
    title: { fr: 'Banque : logo sur chaque dossier et chaque modèle', en: 'Bank: a logo on every folder and model' },
    items: {
      fr: ['Clic droit sur un dossier › « 🖼 Ajouter un logo » (ou dans les réglages d’une modèle) : la photo est recadrée en carré et s’affiche en rond à côté du dossier et dans le menu des modèles. Partagée avec toute l’équipe.'],
      en: ['Right-click a folder › “🖼 Add a logo” (or in a model’s settings): the picture is cropped square and shown as a circle next to the folder and in the models menu. Shared with the whole team.'],
    },
  },
  {
    id: '2026-11-25za',
    date: '2026-11-25',
    title: { fr: 'Banque : banques hors modèle (Telegram…)', en: 'Bank: banks outside models (Telegram…)' },
    items: {
      fr: ['Dans le menu de l’onglet Modèles : « 📁 Nouvelle banque hors modèle » pour une banque à part (Telegram, contenu générique…), sans marché ni dossiers imposés. Elles apparaissent dans un groupe « Hors modèle », toujours visible quel que soit le marché choisi.'],
      en: ['In the Models tab menu: “📁 New bank outside models” for a separate bank (Telegram, generic content…), with no market or forced folders. They show in an “Outside models” group, always visible whatever market is picked.'],
    },
  },
  {
    id: '2026-11-25z9',
    date: '2026-11-25',
    title: { fr: 'Outils : ranger directement dans une modèle', en: 'Tools: save straight into a model' },
    items: {
      fr: ['Studio, Blowsome, téléchargeur Insta et « Spoofer en copies » : le choix « Enregistrer dans » montre la Banque principale PUIS chaque modèle avec ses dossiers (👤 Modèle 1 › Reels…) : le contenu créé va directement dans la banque de la modèle.', 'Genjutsu : si une modèle de la Banque porte le même nom que la modèle Genjutsu, ses rendus vont automatiquement dans « <Modèle> › Genjutsu » ; dans le choix du dossier, les modèles sont signalées « 👤 modèle ».'],
      en: ['Studio, Blowsome, Insta downloader and “Spoof into copies”: the “Save to” choice shows the main bank THEN every model with her folders (👤 Modèle 1 › Reels…): created content goes straight into the model’s bank.', 'Genjutsu: if a Bank model has the same name as the Genjutsu model, her renders automatically go to “<Model> › Genjutsu”; in the folder picker, models are marked “👤 model”.'],
    },
  },
  {
    id: '2026-11-25z8',
    date: '2026-11-25',
    title: { fr: 'Banque : chaque modèle a sa propre banque', en: 'Bank: each model has her own bank' },
    items: {
      fr: ['Onglet « Modèles » : un menu déroulant choisit la modèle (filtre par marché 🇫🇷 / 🇺🇸 / 🇩🇪, modèles groupées), et on ne voit QUE la banque de cette modèle — jamais mélangée aux autres ni à la Banque principale. La dernière modèle ouverte est rouverte. Nouvelle modèle, réglages, template et rangement sont en bas du menu.'],
      en: ['“Models” tab: a dropdown picks the model (filter by market 🇫🇷 / 🇺🇸 / 🇩🇪, models grouped), and you see ONLY that model’s bank — never mixed with the others or the main Bank. The last opened model is reopened. New model, settings, template and sorting are at the bottom of the menu.'],
    },
  },
  {
    id: '2026-11-25z7',
    date: '2026-11-25',
    title: { fr: 'iRemoTech : envoi des vidéos plus fiable', en: 'iRemoTech: more reliable video upload' },
    items: {
      fr: ['Les vidéos sont envoyées sur l’iPhone par le « ticket » recommandé par iRemoTech (jusqu’à 300 Mo, l’ancien envoi plafonné à 100 Mo est obsolète), avec de nouveaux essais automatiques si iRemoTech est saturé ou répond une erreur. Testé en vrai.'],
      en: ['Videos are sent to the iPhone through the “ticket” recommended by iRemoTech (up to 300 MB; the old 100 MB upload is deprecated), with automatic retries when iRemoTech is busy or returns an error. Tested for real.'],
    },
  },
  {
    id: '2026-11-25z6',
    date: '2026-11-25',
    title: { fr: 'Drapeaux visibles sur Windows', en: 'Flags visible on Windows' },
    items: {
      fr: ['Windows n’affiche pas les drapeaux emoji (🇫🇷 apparaissait en « FR ») : ScaleFlow embarque maintenant une police de drapeaux, chargée seulement quand le système en a besoin.'],
      en: ['Windows doesn’t show flag emoji (🇫🇷 showed as “FR”): ScaleFlow now ships a flag font, loaded only when the system needs it.'],
    },
  },
  {
    id: '2026-11-25z5',
    date: '2026-11-25',
    title: { fr: 'Banque : onglet « Modèles » séparé', en: 'Bank: separate “Models” tab' },
    items: {
      fr: ['Nouvel onglet « Modèles » à côté de « Médias », avec exactement le même affichage. « Médias » ne contient plus les dossiers des modèles (impossible d’y toucher par erreur) ; « Modèles » ne contient qu’elles (drapeaux de leurs marchés, clic droit › Réglages de la modèle). Un dossier passe de Médias à une modèle par clic droit › « Envoyer vers une modèle ».'],
      en: ['New “Models” tab next to “Media”, with exactly the same layout. “Media” no longer contains the models’ folders (no accidental changes); “Models” contains only them (market flags, right-click › Model settings). A folder moves from Media to a model via right-click › “Send to a model”.'],
    },
  },
  {
    id: '2026-11-25z4',
    date: '2026-11-25',
    title: { fr: 'Banque : menu déroulant des modèles', en: 'Bank: model dropdown' },
    items: {
      fr: ['Un menu déroulant propre remplace les pastilles : « Toute la Banque », puis les modèles groupées par marché (initiale colorée, nombre de fichiers), un clic sur un marché = toutes ses modèles, et en bas : nouvelle modèle, réglages, template, rangement.', 'Corrigé : un import ou un nouveau dossier fait pendant qu’une modèle est choisie va DANS cette modèle (avant, il partait hors de la modèle).'],
      en: ['A clean dropdown replaces the chips: “Whole Bank”, then models grouped by market (coloured initial, file count), click a market = all its models, and at the bottom: new model, settings, template, sorting.', 'Fixed: an import or a new folder made while a model is selected goes INTO that model (before, it went outside the model).'],
    },
  },
  {
    id: '2026-11-25z3',
    date: '2026-11-25',
    title: { fr: 'Banque : supprimer un dossier garde ses sous-dossiers', en: 'Bank: deleting a folder keeps its subfolders' },
    items: {
      fr: ['Supprimer un dossier ne mélange plus tout : ses sous-dossiers sont gardés et remontent d’un niveau (avant, tous les fichiers étaient sortis de leurs dossiers). Aucun fichier n’est jamais supprimé.', 'Gros dossier (plus de 50 fichiers) ou dossier d’une modèle : il faut retaper son nom pour confirmer la suppression.'],
      en: ['Deleting a folder no longer mixes everything: its subfolders are kept and move up one level (before, every file was taken out of its folders). No file is ever deleted.', 'Big folder (over 50 files) or a model’s folder: you must type its name to confirm the deletion.'],
    },
  },
  {
    id: '2026-11-25z2',
    date: '2026-11-25',
    title: { fr: 'Banque : tous les fichiers affichés par défaut', en: 'Bank: every file shown by default' },
    items: {
      fr: ['« Ranger les publiés à part » est maintenant COUPÉ par défaut : les vidéos déjà publiées restent visibles dans leurs dossiers (elles semblaient avoir disparu). À cocher seulement si on veut les cacher.'],
      en: ['“Keep posted media apart” is now OFF by default: already-posted videos stay visible in their folders (they looked like they had vanished). Tick it only to hide them.'],
    },
  },
  {
    id: '2026-11-25z',
    date: '2026-11-25',
    title: { fr: 'Banque : annuler la suppression d’un dossier', en: 'Bank: undo a folder deletion' },
    items: {
      fr: ['Après la suppression d’un dossier, un bandeau « ↩ Annuler la suppression » remet chaque média dans son dossier d’origine et recrée les dossiers (7 jours, sur le navigateur qui a supprimé). Rappel : supprimer un dossier n’efface jamais ses médias.', 'Nouveau dossier spécial « Sans dossier » pour retrouver d’un coup les médias sortis d’un dossier supprimé.'],
      en: ['After deleting a folder, a “↩ Undo deletion” bar puts every media back in its original folder and recreates the folders (7 days, on the browser that deleted it). Reminder: deleting a folder never erases its media.', 'New special “No folder” folder to find at once the media taken out of a deleted folder.'],
    },
  },
  {
    id: '2026-11-25y',
    date: '2026-11-25',
    title: { fr: 'Banque : modèles en pastilles', en: 'Bank: models as chips' },
    items: {
      fr: ['En haut de la Banque, les modèles s’affichent en pastilles (initiale colorée + drapeaux de ses marchés), avec « Toute la Banque » par défaut : rien ne change pour ceux qui ne cliquent pas. Clic sur une modèle = ses dossiers seulement ; clic sur un drapeau = toutes les modèles de ce marché ; clic droit = ses réglages ; « + » = nouvelle modèle. Plus d’espace « Commun » imposé, et le choix n’est pas gardé d’une visite à l’autre.'],
      en: ['At the top of the Bank, models show as chips (coloured initial + her market flags), with “Whole Bank” by default: nothing changes for those who don’t click. Click a model = her folders only; click a flag = all models of that market; right-click = her settings; “+” = new model. No more forced “Shared” space, and the choice isn’t kept between visits.'],
    },
  },
  {
    id: '2026-11-25x',
    date: '2026-11-25',
    title: { fr: 'iRemoTech : Reels sans le « + »', en: 'iRemoTech: Reels without the “+”' },
    items: {
      fr: ['Le posting ouvre maintenant la galerie « New reel » DIRECTEMENT (commande iRemoTech), sans passer par le +, la feuille Create ni la barre POST / REEL : la vidéo la plus récente est ouverte dans l’éditeur. Le + reste en secours.', 'La bascule de compte ouvre l’onglet Profil directement, au lieu de viser l’icône de la barre d’onglets.'],
      en: ['Posting now opens the “New reel” gallery DIRECTLY (iRemoTech command), without the +, the Create sheet or the POST / REEL bar: the latest video opens in the editor. The + stays as a fallback.', 'Account switching opens the Profile tab directly, instead of aiming at the tab bar icon.'],
    },
  },
  {
    id: '2026-11-25w',
    date: '2026-11-25',
    title: { fr: 'Banque : envoyer un dossier vers une modèle', en: 'Bank: send a folder to a model' },
    items: {
      fr: ['Clic droit sur un dossier › « Envoyer vers une modèle » : choisis la modèle et la rubrique ; le dossier part avec ses sous-dossiers, ou son contenu est fusionné dedans. Rien n’est supprimé.'],
      en: ['Right-click a folder › “Send to a model”: pick the model and the section; the folder moves with its subfolders, or its content is merged in. Nothing is deleted.'],
    },
  },
  {
    id: '2026-11-25v',
    date: '2026-11-25',
    title: { fr: 'iRemoTech : anti-doublon renforcé', en: 'iRemoTech: stronger duplicate protection' },
    items: {
      fr: ['Un compte ne reçoit plus jamais une autre copie spoofée d’une vidéo qu’il a déjà postée, même des jours après (historique partagé avec l’équipe).', 'Pool choisi à la main : seules les vidéos jamais publiées sont prises, comme pour un dossier.'],
      en: ['An account never gets another spoofed copy of a video it already posted, even days later (history shared with the team).', 'Hand-picked pool: only never-posted videos are used, like a folder.'],
    },
  },
  {
    id: '2026-11-25u',
    date: '2026-11-25',
    title: { fr: 'Banque : modèles par marché et template de dossiers', en: 'Bank: models by market and folder template' },
    items: {
      fr: [
        'Menus déroulants en haut de la Banque : marché (🇫🇷 / 🇺🇸 / 🇩🇪) puis modèle, les modèles groupées par marché (une modèle peut être sur plusieurs marchés). Choisir un marché montre toutes ses modèles + Commun.',
        '« 📐 Template » : la liste des dossiers créés pour chaque nouvelle modèle (« Reels/Originaux », « Stories/CTA »…), modifiable et partagée avec l’équipe ; « Appliquer aux modèles existantes » ajoute seulement les dossiers manquants.',
        '« + Modèle » : nom + marchés, tous les dossiers du template créés d’un coup. « ⚙ Modèle » : changer ses marchés, compléter ses dossiers ou la retirer.',
      ],
      en: [
        'Dropdowns at the top of the Bank: market (🇫🇷 / 🇺🇸 / 🇩🇪) then model, models grouped by market (a model can be on several markets). Picking a market shows all its models + Shared.',
        '“📐 Template”: the list of folders created for every new model (“Reels/Originaux”, “Stories/CTA”…), editable and shared with the team; “Apply to existing models” only adds missing folders.',
        '“+ Model”: name + markets, every template folder created at once. “⚙ Model”: change her markets, complete her folders or remove her.',
      ],
    },
  },
  {
    id: '2026-11-25t',
    date: '2026-11-25',
    title: { fr: 'Banque rangée par modèle', en: 'Bank organised by model' },
    items: {
      fr: [
        'Sélecteur « Modèle » en haut de la Banque : chaque modèle a son espace avec les mêmes rubriques (Reels / Feed / Stories / Genjutsu), plus un espace « 🌐 Commun » pour le contenu réutilisable par toutes. Partagé avec toute l’équipe.',
        'Copies spoofées EMPILÉES sous leur original (« ⧉ 3 copies », clic pour déplier) : la grille ne montre plus 5 fois la même vidéo.',
        'Médias déjà publiés rangés à part (dossier « Publiés ») : la liste ne montre que ce qui reste à poster.',
        '« 🧭 Ranger par modèle » : propose de déplacer les dossiers d’après leur nom (« mod 122 » → Modèle 1 › Reels), à valider avant ; rien n’est supprimé.',
      ],
      en: [
        '“Model” picker at the top of the Bank: each model has her space with the same sections (Reels / Feed / Stories / Genjutsu), plus a “🌐 Shared” space for content every model can use. Shared with the whole team.',
        'Spoofed copies STACKED under their original (“⧉ 3 copies”, click to expand): the grid no longer shows the same video 5 times.',
        'Already-posted media kept apart (“Posted” folder): the list only shows what’s left to post.',
        '“🧭 Sort by model”: suggests moving folders based on their name (“mod 122” → Model 1 › Reels), to confirm first; nothing is deleted.',
      ],
    },
  },
  {
    id: '2026-11-25s',
    date: '2026-11-25',
    title: { fr: 'iRemoTech : corrections après les logs du 25/11', en: 'iRemoTech: fixes from the 25/11 logs' },
    items: {
      fr: [
        'Écran inattendu après le + (vidéo en lecture, ni galerie ni barre des modes) : Instagram remis à zéro puis + à nouveau, au lieu de chercher POST / REEL à l’aveugle.',
        'Compte non atteint (bascule impossible) : ses autres posts de la session sont sautés tout de suite, au lieu de refaire 5 fois mode avion + bascule.',
        'Mode avion : plus de fausse alerte « toujours en mode avion » quand la barre d’état montre « 5G » / « LTE ».',
        'Éditeur vidéo reconnu même quand l’OCR ne lit qu’un outil (« Captions ») : « Next → » visé sous la barre d’outils.',
        'Localisation : résultat sur deux lignes (« Berlin » puis « Germany » dessous) reconnu.',
        'Journal plus lisible : plus de lignes « recherche popup… introuvable » à chaque post.',
      ],
      en: [
        'Unexpected screen after + (video playing, no gallery nor mode bar): Instagram reset then + again, instead of blindly looking for POST / REEL.',
        'Account not reached (switch impossible): its other posts in the session are skipped at once, instead of 5 rounds of airplane mode + switch.',
        'Airplane mode: no more false “still in airplane mode” alert when the status bar shows “5G” / “LTE”.',
        'Video editor recognised even when OCR reads a single tool (“Captions”): “Next →” aimed below the toolbar.',
        'Location: two-line result (“Berlin” then “Germany” below) recognised.',
        'Cleaner log: no more “popup search… not found” lines on every post.',
      ],
    },
  },
  {
    id: '2026-11-25r',
    date: '2026-11-25',
    title: { fr: 'Story CTA : textes générés par IA', en: 'Story CTA: AI-generated texts' },
    items: {
      fr: ['Onglet Story › Texte du sticker › « ✨ IA » : chaque compte reçoit un texte CTA différent (2 à 6 mots, ❤️ 💕 💗), généré avec le prompt CTA de l’équipe pour le marché choisi (FR / DE / US). Aperçu et prompt modifiable ; « Mes textes » reste disponible.', 'Le journal de la dernière session iRemoTech est gardé après un rafraîchissement (bouton « 📋 Copier le journal »).'],
      en: ['Story tab › Sticker text › “✨ AI”: each account gets a different CTA text (2 to 6 words, ❤️ 💕 💗), generated with the team’s CTA prompt for the chosen market (FR / DE / US). Preview and editable prompt; “My texts” is still available.', 'The last iRemoTech session log is kept after a refresh (“📋 Copy log” button).'],
    },
  },
  {
    id: '2026-11-25q',
    date: '2026-11-25',
    title: { fr: 'iRemoTech : « Next » de l’éditeur fiable', en: 'iRemoTech: reliable editor “Next”' },
    items: {
      fr: ['Nouvel éditeur vidéo d’Instagram (sans « Edit video ») : « Next → » est visé sous la barre d’outils (Audio / Text / Voice / Captions / Overlay), jamais à une hauteur fixe qui pouvait tomber sur « Overlay ». Un outil ouvert par erreur est refermé.'],
      en: ['New Instagram video editor (no “Edit video”): “Next →” is aimed below the toolbar (Audio / Text / Voice / Captions / Overlay), never at a fixed height that could land on “Overlay”. A tool opened by mistake is closed.'],
    },
  },
  {
    id: '2026-11-25p',
    date: '2026-11-25',
    title: { fr: 'iRemoTech : caméra REEL gérée', en: 'iRemoTech: REEL camera handled' },
    items: {
      fr: ['Quand le + ouvre la caméra REEL avec « POST » coupé à gauche (« OST STORY REEL »), ScaleFlow le sélectionne quand même (galerie « New post », chemin testé) au lieu de taper à l’aveugle.', 'Si la galerie ne s’ouvre pas depuis la caméra, le post s’arrête proprement (Instagram relancé) au lieu d’enchaîner des taps au hasard.'],
      en: ['When the + opens the REEL camera with “POST” cut off on the left (“OST STORY REEL”), ScaleFlow still selects it (“New post” gallery, tested path) instead of tapping blindly.', 'If the gallery doesn’t open from the camera, the post stops cleanly (Instagram restarted) instead of chaining random taps.'],
    },
  },
  {
    id: '2026-11-25o',
    date: '2026-11-25',
    title: { fr: 'iRemoTech : moins de faux « échec » après Share', en: 'iRemoTech: fewer false “failed” after Share' },
    items: {
      fr: ['Après Share, l’écran est relu jusqu’à 3 fois : une capture ratée ne compte plus comme « pas publié ». Le bandeau « Posting… » vaut publication.', 'Share n’est retapé que si la page de partage est vraiment encore là (plus de faux échec quand le Reel était déjà parti, plus de risque de double post).'],
      en: ['After Share, the screen is read up to 3 times: a failed screenshot no longer counts as “not posted”. The “Posting…” banner counts as posted.', 'Share is only tapped again if the share page is really still there (no more false failure when the Reel had already gone, no double-post risk).'],
    },
  },
  {
    id: '2026-11-25n',
    date: '2026-11-25',
    title: { fr: 'iRemoTech : reprise propre après un post raté', en: 'iRemoTech: clean restart after a failed post' },
    items: {
      fr: ['Post raté : il est abandonné (jamais retenté) et Instagram est fermé tout de suite ; le post suivant repart d’un Instagram propre (réouvert, compte vérifié). Vaut pour TOUT échec (compte non atteint, média non injecté, post interrompu) et aussi pour les containers.', 'Une erreur inattendue pendant un post n’arrête plus toute la session de l’iPhone.'],
      en: ['Failed post: it is dropped (never retried) and Instagram is closed at once; the next post starts from a clean Instagram (reopened, account checked). Applies to EVERY failure (account not reached, media not injected, post interrupted) and also to containers.', 'An unexpected error during a post no longer stops the whole iPhone session.'],
    },
  },
  {
    id: '2026-11-25m',
    date: '2026-11-25',
    title: { fr: 'iRemoTech : aperçu plein écran de la vidéo fermé', en: 'iRemoTech: full-screen video preview closed' },
    items: {
      fr: ['Quand Instagram ouvre la vidéo en plein écran avec un bouton « Done » (tap sur la miniature de la page de partage), ScaleFlow tape Done et continue le post au lieu de rester bloqué.'],
      en: ['When Instagram opens the video full screen with a “Done” button (tap on the share-page thumbnail), ScaleFlow taps Done and carries on with the post instead of getting stuck.'],
    },
  },
  {
    id: '2026-11-25l',
    date: '2026-11-25',
    title: { fr: 'Posting : un seul marché pour tous les comptes', en: 'Posting: one market for all accounts' },
    items: {
      fr: ['Plus de « Marché de chaque compte » dans le Posting : le marché choisi (ex. 🇩🇪 Allemagne) sert pour toutes les descriptions et localisations du posting.'],
      en: ['No more “Market of each account” in Posting: the chosen market (e.g. 🇩🇪 Germany) is used for every caption and location of the posting.'],
    },
  },
  {
    id: '2026-11-25k',
    date: '2026-11-25',
    title: { fr: 'Téléchargeur Insta : choix du dossier', en: 'Insta downloader: folder choice' },
    items: {
      fr: ['Le dossier de la Banque se choisit dans la liste des dossiers existants (ou « + Nouveau dossier… ») ; « Téléchargements Insta » reste le défaut. Option pour tout ranger directement dans le dossier, sans les sous-dossiers Reels / Photos.'],
      en: ['The Bank folder is picked from the existing folders (or “+ New folder…”); “Téléchargements Insta” stays the default. Option to save everything straight into the folder, without the Reels / Photos subfolders.'],
    },
  },
  {
    id: '2026-11-25j',
    date: '2026-11-25',
    title: { fr: 'Descriptions de Reels beaucoup plus rapides', en: 'Much faster Reel captions' },
    items: {
      fr: ['Les descriptions sont préparées à l’avance en fond (jusqu’à 60, seulement pour le ou les marchés du dernier posting) : au lancement elles sont prêtes tout de suite.', 'Tous les marchés (FR / US / DE) et tous les modèles Groq travaillent en même temps, par lots de 15.', 'Corrigé : un modèle retiré par Groq (« llama-3.3-70b-versatile does not exist ») bloquait tout pendant 5 min. ScaleFlow lit maintenant la liste des modèles disponibles pour ta clé et n’utilise que ceux-là.', 'Un modèle dont le quota du jour est épuisé est mis de côté tout de suite (plus d’attente de 30 min dessus) : les autres modèles continuent.'],
      en: ['Captions are prepared in the background ahead of time (up to 60, only for the market(s) of the last posting): they are ready instantly at launch.', 'All markets (FR / US / DE) and all Groq models work at the same time, in batches of 15.', 'Fixed: a model retired by Groq (“llama-3.3-70b-versatile does not exist”) blocked everything for 5 min. ScaleFlow now reads the models available for your key and only uses those.', 'A model whose daily quota is used up is set aside at once (no more 30-min wait on it): the other models carry on.'],
    },
  },
  {
    id: '2026-11-25i',
    date: '2026-11-25',
    title: { fr: 'iRemoTech : écran « We removed some content » fermé', en: 'iRemoTech: “We removed some content” screen closed' },
    items: {
      fr: ['Quand Instagram affiche « What happened · We removed some content or messages », ScaleFlow le ferme par la croix en haut à droite et continue.'],
      en: ['When Instagram shows “What happened · We removed some content or messages”, ScaleFlow closes it with the top-right ✕ and carries on.'],
    },
  },
  {
    id: '2026-11-25h',
    date: '2026-11-25',
    title: { fr: 'Descriptions IA : en quantité illimitée', en: 'AI captions: unlimited amounts' },
    items: {
      fr: ['Génération refaite pour tenir 100 descriptions et plus : plusieurs modèles Groq en parallèle (un quota chacun), attente du délai exact quand Groq limite, requêtes plus légères, plus de délai maximum fixe (arrêt seulement si Groq ne répond plus pendant 5 min). Les descriptions en trop sont gardées en réserve pour la prochaine fois, jamais servies deux fois.'],
      en: ['Generation rebuilt to handle 100+ captions: several Groq models in parallel (one quota each), waits exactly as long as Groq asks when rate-limited, lighter requests, no more fixed time limit (stops only if Groq stops answering for 5 min). Extra captions are kept in reserve for next time, never served twice.'],
    },
  },
  {
    id: '2026-11-25g',
    date: '2026-11-25',
    title: { fr: 'iRemoTech : jamais deux fois la même vidéo', en: 'iRemoTech: never the same video twice' },
    items: {
      fr: [
        'Reels et carrousels : seules les vidéos jamais publiées sont prises (mode dossier), chacune une seule fois ; un compte ne reçoit jamais deux versions de la même vidéo (« vid 122 », « vid 122 · v1 », « · copie 2 »). Pas assez de médias → rien ne part, avec le nombre manquant.',
        'Nouvelle option « 🗑 Supprimer de la Banque une fois publiée » pour les Reels (décochée par défaut).',
        'Légende validée plus vite (la coche est tapée directement, plus de recherche du mot « OK »).',
      ],
      en: [
        'Reels and carousels: only never-posted videos are picked (folder mode), each only once; an account never gets two versions of the same video (“vid 122”, “vid 122 · v1”, “· copie 2”). Not enough media → nothing starts, with the missing count.',
        'New “🗑 Delete from the Bank once posted” option for Reels (off by default).',
        'Caption confirmed faster (the checkmark is tapped directly, no more searching for the word “OK”).',
      ],
    },
  },
  {
    id: '2026-11-25f',
    date: '2026-11-25',
    title: { fr: 'iRemoTech : bouton AssistiveTouch et captures refusées gérés', en: 'iRemoTech: AssistiveTouch button and refused captures handled' },
    items: {
      fr: [
        'Le rond gris AssistiveTouch d’iOS posé sur le « + » d’Instagram ouvrait le sélecteur d’apps (plus aucun post possible, vu en vrai sur un iPhone) : ScaleFlow le repère et le fait glisser sur le bord droit avant de publier.',
        'Capture d’écran refusée par iRemoTech (beaucoup d’iPhones en même temps) : réessayée partout au lieu d’abandonner le post (« écran illisible »).',
        'Localisation un peu plus rapide (attentes raccourcies). Testé en vrai sur un iPhone jusqu’au bouton Share, sans publier.',
      ],
      en: [
        'iOS’s grey AssistiveTouch button sitting on Instagram’s “+” opened the app switcher (no more posting possible, seen live on an iPhone): ScaleFlow finds it and drags it to the right edge before posting.',
        'Screen capture refused by iRemoTech (many iPhones at once): retried everywhere instead of dropping the post (“unreadable screen”).',
        'Slightly faster location (shorter waits). Tested live on an iPhone up to the Share button, without posting.',
      ],
    },
  },
  {
    id: '2026-11-25d',
    date: '2026-11-25',
    title: { fr: 'iRemoTech : plus de compte « perdu »', en: 'iRemoTech: no more “lost” account' },
    items: {
      fr: [
        'Instagram resté sur le profil d’un autre compte (ouvert par erreur pendant le scroll) : ScaleFlow revient en arrière au lieu de taper sur la grille de vidéos ; la bascule de compte remarche (testé sur un iPhone : @kenzliannah, @viktoria.blume, @miyy.asternchen).',
        'Fermeture complète d’Instagram entre deux comptes plus jamais sautée (capture réessayée) ; si ScaleFlow ne retrouve plus l’accueil ou le profil, Instagram est fermé puis rouvert sur l’accueil.',
        'Scroll : démarre toujours depuis le fil d’accueil ; alerte iOS « Location Services » fermée (Cancel).',
      ],
      en: [
        'Instagram stuck on another account’s profile (opened by mistake while scrolling): ScaleFlow goes back instead of tapping the video grid; account switching works again (tested on an iPhone: @kenzliannah, @viktoria.blume, @miyy.asternchen).',
        'Full Instagram close between accounts is never skipped anymore (capture retried); if ScaleFlow can’t find home or the profile, Instagram is closed and reopened on home.',
        'Scrolling always starts from the home feed; iOS “Location Services” alert dismissed (Cancel).',
      ],
    },
  },
  {
    id: '2026-11-25c',
    date: '2026-11-25',
    title: { fr: 'iRemoTech : sessions plus fiables', en: 'iRemoTech: more reliable sessions' },
    items: {
      fr: [
        'Bascule de compte : si le profil n’est pas reconnu, essai direct sur le nom du compte en haut.',
        'Localisation : ligne « Add location » trouvée sous « Tag people » même si son texte n’est pas lu ; lieu déjà posé reconnu même page défilée (plus de 2e essai inutile).',
      ],
      en: [
        'Account switch: if the profile isn’t recognised, the account name at the top is tried directly.',
        'Location: the “Add location” row is found under “Tag people” even when its text isn’t read; a set location is recognised even when the page is scrolled (no more pointless 2nd attempt).',
      ],
    },
  },
  {
    id: '2026-11-25b',
    date: '2026-11-25',
    title: { fr: 'Comptes iRemoTech : marché, NEW, lien CTA, Story · Spoof : dossier au choix', en: 'iRemoTech accounts: market, NEW, CTA link, Story · Spoof: choose folder' },
    items: {
      fr: [
        'iPhones dans l’ordre (1, 2, 3… 10) partout, aussi dans l’étape « Où ? » (par groupe puis par nom) ; liste des comptes : filtre par marché, badge NEW sur les comptes ajoutés il y a moins de 24 h.',
        'Lien CTA de chaque compte modifiable directement dans la liste (partagé avec l’équipe et repris par la Story CTA en masse).',
        'Story CTA : « en ligne · il y a 2 h » si une Story CTA publiée par ScaleFlow a moins de 24 h, sinon la date de la dernière.',
        'Banque › Spoofer en copies : choix du dossier où ranger les copies (existant ou nouveau).',
      ],
      en: [
        'iPhones in order (1, 2, 3… 10) everywhere, including the “Where?” step (by group then by name); accounts list: market filter, NEW badge on accounts added less than 24 h ago.',
        'Each account’s CTA link editable right in the list (shared with the team and used by mass CTA Stories).',
        'CTA Story: “live · 2 h ago” if a CTA Story posted by ScaleFlow is under 24 h old, otherwise the date of the last one.',
        'Bank › Spoof into copies: choose the folder for the copies (existing or new).',
      ],
    },
  },
  {
    id: '2026-11-25a',
    date: '2026-11-25',
    title: { fr: 'iRemoTech : plus d’attente sur la page de partage', en: 'iRemoTech: no more waiting on the share page' },
    items: {
      fr: ['Lieu posé reconnu tout de suite (même si le bouton Share est caché par le panneau iRemoTech) : plus de faux « non confirmé », de glissements inutiles ni de 2e essai qui défile pour rien. La ville est choisie avant les lieux qui portent son nom (« Frankfurt, Germany » plutôt que « Frankfurt Germany Temple »).'],
      en: ['A set location is recognised right away (even when the Share button is hidden by the iRemoTech panel): no more false “not confirmed”, useless swipes or a pointless 2nd attempt. The city is picked before places named after it (“Frankfurt, Germany” rather than “Frankfurt Germany Temple”).'],
    },
  },
  {
    id: '2026-11-24m',
    date: '2026-11-24',
    title: { fr: 'iRemoTech : corrections après la grosse session', en: 'iRemoTech: fixes after the big session' },
    items: {
      fr: [
        'Localisation : la ville n’est plus retapée pendant la frappe (« Stuttgart, GermanyStuttgart… » ne donnait aucun résultat) ; lieu confirmé aussi par le nom de la ville.',
        'Page de partage plus prise pour l’éditeur de légende (fini les « ✓ » en boucle puis « Add location introuvable »).',
        'Offre « Meta Verified » par-dessus le créateur → fermée (aucun abonnement) ; feuille « accès aux photos » qui restait → bouton bleu repéré à sa couleur.',
        'Journal : un post raté relancé sur le même compte est indiqué comme tel.',
      ],
      en: [
        'Location: the city is no longer retyped mid-typing (“Stuttgart, GermanyStuttgart…” gave no results); location also confirmed by the city name.',
        'The share page is no longer mistaken for the caption editor (no more looping “✓” then “Add location not found”).',
        '“Meta Verified” offer over the creator → closed (no subscription); stuck “photo access” sheet → blue button found by colour.',
        'Log: a failed post retried on the same account is labelled as such.',
      ],
    },
  },
  {
    id: '2026-11-24l',
    date: '2026-11-24',
    title: { fr: 'iRemoTech et GeeLark : nouvelles bannières', en: 'iRemoTech and GeeLark: new banners' },
    items: {
      fr: ['Chaque onglet iRemoTech (Accueil, Téléphones, Posting, Story CTA, Warm-up, Création de compte, Setup) et les pages GeeLark (Publication, Téléphones, Warmup, Programmé) ont une bannière photo réaliste, avec le titre et les infos par-dessus.'],
      en: ['Every iRemoTech tab (Home, Phones, Posting, Story CTA, Warm-up, Account creation, Setup) and the GeeLark pages (Publishing, Phones, Warmup, Scheduled) get a realistic photo banner, with the title and info on top.'],
    },
  },
  {
    id: '2026-11-24k',
    date: '2026-11-24',
    title: { fr: 'iRemoTech : la localisation ne bloque plus la session', en: 'iRemoTech: location no longer blocks the session' },
    items: {
      fr: ['Feuille « Locations » restée ouverte (champ vide) : ScaleFlow retape la ville, et en cas d’échec ferme la feuille par la croix ✕ (ou en la glissant), vérifié, puis publie sans lieu au lieu de bloquer toute la session.'],
      en: ['“Locations” sheet left open (empty field): ScaleFlow retypes the city and, if it still fails, closes the sheet with the ✕ (or by swiping it down), verified, then posts without a location instead of blocking the whole session.'],
    },
  },
  {
    id: '2026-11-24j',
    date: '2026-11-24',
    title: { fr: 'iRemoTech : bascule de compte réparée', en: 'iRemoTech: account switching fixed' },
    items: {
      fr: ['Sur certains iPhones, la barre d’onglets flottante est plus étroite : le tap sur « Profil » tombait au bord et la bascule de compte échouait. ScaleFlow vise maintenant l’icône dans les deux barres (testé en vrai sur un iPhone).', 'Session de posts : sur un compte, post → scroll → retour VÉRIFIÉ au fil d’accueil (le « + ») → post… ; une fois ses posts finis, Instagram est fermé, l’IP change (mode avion) et on passe au compte suivant. Plus de scroll avant le 1er post d’un compte.'],
      en: ['On some iPhones the floating tab bar is narrower: the “Profile” tap landed on the edge and account switching failed. ScaleFlow now targets the icon in both bars (tested live on an iPhone).', 'Post sessions: on one account, post → scroll → VERIFIED return to the home feed (the “+”) → post…; once its posts are done, Instagram is closed, the IP changes (airplane mode) and the next account starts. No more scrolling before an account’s first post.'],
    },
  },
  {
    id: '2026-11-24i',
    date: '2026-11-24',
    title: { fr: 'Genjutsu : rendus partagés dans l’agence', en: 'Genjutsu: renders shared across the agency' },
    items: {
      fr: ['Quand le stockage du navigateur était plein, les derniers rendus Genjutsu n’étaient plus enregistrés et disparaissaient au rechargement. ScaleFlow allège maintenant les anciens rendus terminés pour toujours garder les nouveaux. Jusqu’à 500 rendus gardés.', 'La liste des rendus est maintenant sur le serveur, partagée avec toute l’agence (avec le nom de qui l’a lancé) ; chaque rendu avance sur le navigateur qui l’a lancé.'],
      en: ['When the browser storage was full, the latest Genjutsu renders were no longer saved and disappeared on reload. ScaleFlow now slims down old finished renders to always keep the new ones. Up to 500 renders kept.', 'The render list now lives on the server, shared with the whole agency (with who launched it); each render progresses in the browser that launched it.'],
    },
  },
  {
    id: '2026-11-24h',
    date: '2026-11-24',
    title: { fr: 'Descriptions IA : plus de « aucun modèle disponible »', en: 'AI captions: no more “no model available”' },
    items: {
      fr: ['Descriptions générées par lots de 10 (au lieu de 20) sans renvoyer tout l’historique : la limite de débit de Groq n’est plus dépassée. Si un modèle est saturé, ScaleFlow passe au suivant ; si tout échoue, la vraie raison s’affiche.', 'Toutes les descriptions sont générées : un lot raté est relancé (pauses croissantes, lots plus petits) jusqu’à les avoir toutes ; jamais de posting avec des descriptions réutilisées.'],
      en: ['Captions generated in batches of 10 (instead of 20) without resending the whole history: Groq’s rate limit is no longer exceeded. If a model is saturated, ScaleFlow moves to the next one; if all fail, the real reason is shown.', 'All captions are generated: a failed batch is retried (growing pauses, smaller batches) until all are ready; never a run with reused captions.'],
    },
  },
  {
    id: '2026-11-24g',
    date: '2026-11-24',
    title: { fr: 'Accueil et Explorer : nouveaux visuels', en: 'Home and Explore: new visuals' },
    items: {
      fr: ['Nouvelles photos façon contenu de créatrice (scènes du quotidien filmées au téléphone) pour les aperçus des outils, à la une et les cartes, quand ton feed n’a pas encore assez de photos.'],
      en: ['New creator-style photos (everyday scenes shot on a phone) for tool previews, featured tiles and cards, when your feed doesn’t have enough photos yet.'],
    },
  },
  {
    id: '2026-11-24f',
    date: '2026-11-24',
    title: { fr: 'iRemoTech : légende validée avec la nouvelle coche', en: 'iRemoTech: caption confirmed with the new checkmark' },
    items: {
      fr: ['Instagram a remplacé le bouton « OK » de l’éditeur de légende par une coche bleue en haut à droite : ScaleFlow la tape et vérifie que l’éditeur est fermé avant de publier (coche repérée à sa couleur, aussi quand la liste des hashtags suggérés est ouverte). Plus de défilement dans cette liste pendant la recherche de « Add location ». Testé en vrai sur un iPhone : l’éditeur est reconnu à sa coche bleue (le titre « Caption » sur fond gris n’était pas lu).'],
      en: ['Instagram replaced the caption editor’s “OK” button with a blue checkmark at the top right: ScaleFlow taps it and checks the editor is closed before posting (checkmark found by its colour, even when the suggested hashtags list is open). No more scrolling in that list while looking for “Add location”. Tested live on an iPhone: the editor is recognised by its blue checkmark (the “Caption” title on grey wasn’t read).'],
    },
  },
  {
    id: '2026-11-24e',
    date: '2026-11-24',
    title: { fr: 'iRemoTech : popups Instagram gérés', en: 'iRemoTech: Instagram popups handled' },
    items: {
      fr: ['Si Instagram affiche « Finish setting up your profile » (pendant le scroll entre deux posts ou avant un post), ScaleFlow tape « Not now » et continue le posting.', 'Écran « Allow Instagram to access your camera and microphone » → Continue, puis Allow sur les alertes iOS caméra / micro.', 'Écrans Meta « pub » (UE) : Get started → « Use free of charge with ads » (jamais l’abonnement payant) → Continue → Agree → OK.'],
      en: ['If Instagram shows “Finish setting up your profile” (while scrolling between posts or before a post), ScaleFlow taps “Not now” and keeps posting.', '“Allow Instagram to access your camera and microphone” screen → Continue, then Allow on the iOS camera / microphone alerts.', 'Meta “ads” screens (EU): Get started → “Use free of charge with ads” (never the paid subscription) → Continue → Agree → OK.'],
    },
  },
  {
    id: '2026-11-24d',
    date: '2026-11-24',
    title: { fr: 'Nouvelle page d’accueil', en: 'New home page' },
    items: {
      fr: ['Page publique refaite : plus sobre, photos d’une vraie ferme de téléphones, vignettes de Reels du quotidien (plus de visages de banque d’images), titres plus lisibles, mise en page éditoriale. L’écran de connexion prend le même style.'],
      en: ['Public page redesigned: more understated, photos of a real phone farm, everyday Reel thumbnails (no more stock faces), more readable headings, editorial layout. The sign-in screen gets the same style.'],
    },
  },
  {
    id: '2026-11-24c',
    date: '2026-11-24',
    title: { fr: 'iRemoTech : groupes, marchés et comptes plus clairs', en: 'iRemoTech: groups, markets and clearer accounts' },
    items: {
      fr: [
        'Groupes : bouton « ＋ Créer un groupe », menu pour mettre chaque iPhone dans un groupe (ou tous les iPhones cochés d’un coup), puis filtre par groupe dans Posting, Story, Warm-up… Marché par iPhone aussi. Tout est partagé avec l’équipe.',
        'Comptes détectés automatiquement toutes les 12 h : un compte déconnecté disparaît, 5 comptes max par iPhone.',
        'Statuts des comptes retirés (iRemoTech ne donne pas ceux du tableau de bord) : plus d’icônes rouges trompeuses.',
        'Story CTA : pool de textes CTA de l’équipe et lien CTA de chaque compte enregistré pour tous, pré-rempli à chaque Story.',
      ],
      en: [
        'Groups: “＋ Create a group” button, a menu to put each iPhone in a group (or all selected iPhones at once), then filter by group in Posting, Story, Warm-up… Market per iPhone too. Everything is shared with the team.',
        'Accounts detected automatically every 12 h: a logged-out account disappears, 5 accounts max per iPhone.',
        'Account statuses removed (iRemoTech doesn’t provide the dashboard ones): no more misleading red icons.',
        'Story CTA: team CTA text pool, and each account’s CTA link saved for everyone and pre-filled for every Story.',
      ],
    },
  },
  {
    id: '2026-11-24b',
    date: '2026-11-24',
    title: { fr: 'iRemoTech : plus de page noire', en: 'iRemoTech: no more black page' },
    items: {
      fr: ['Si la page iRemoTech rencontre une erreur, elle affiche le message exact (bouton « Copier l’erreur ») avec « Réessayer » et « Réinitialiser les réglages iRemoTech de ce navigateur », au lieu d’une page noire. Après une mise à jour, la page se recharge seule si besoin.'],
      en: ['If the iRemoTech page hits an error, it shows the exact message (“Copy the error” button) with “Retry” and “Reset this browser’s iRemoTech settings”, instead of a black page. After an update, the page reloads itself if needed.'],
    },
  },
  {
    id: '2026-11-24a',
    date: '2026-11-24',
    title: { fr: 'iRemoTech : page noire corrigée', en: 'iRemoTech: black page fixed' },
    items: {
      fr: ['Corrigé : l’onglet iRemoTech pouvait planter (page noire) au chargement, depuis l’ajout des journaux de lancements.'],
      en: ['Fixed: the iRemoTech tab could crash (black page) on load, since run logs were added.'],
    },
  },
  {
    id: '2026-11-23c',
    date: '2026-11-23',
    title: { fr: 'iRemoTech : nouvelle barre d’Instagram et bascule de compte sûre', en: 'iRemoTech: new Instagram bar and safe account switching' },
    items: {
      fr: [
        'Compatible avec la nouvelle barre d’onglets flottante d’Instagram (l’onglet Profil n’était plus touché : « compte non atteint »). Testé sur un iPhone à 5 comptes : bascule réussie sur chacun.',
        'Bascule vérifiée par le nom en haut du profil ; aucun tap n’est envoyé si la liste des comptes s’est refermée (un tap pouvait tomber sur un compte suggéré).',
        'Un profil connecté n’est plus pris pour l’écran « Join Instagram ». Les journaux disent « compte » (et non « container ») sur un iPhone normal.',
      ],
      en: [
        'Works with Instagram’s new floating tab bar (the Profile tab wasn’t hit anymore: “account not reached”). Tested on an iPhone with 5 accounts: switched to each one.',
        'Switch verified by the name at the top of the profile; no tap is sent if the account list closed (a tap could land on a suggested account).',
        'A logged-in profile is no longer mistaken for the “Join Instagram” screen. Logs say “account” (not “container”) on a regular iPhone.',
      ],
    },
  },
  {
    id: '2026-11-23b',
    date: '2026-11-23',
    title: { fr: 'iRemoTech : journaux des lancements gardés', en: 'iRemoTech: run logs kept' },
    items: {
      fr: ['Chaque lancement garde son journal complet (20 derniers, même après rafraîchissement) : « 📜 Journaux des lancements précédents » pour savoir pourquoi un post a échoué, et « 📋 Copier le journal » pour l’envoyer.'],
      en: ['Each run keeps its full log (last 20, even after a refresh): “📜 Logs of previous runs” to see why a post failed, and “📋 Copy log” to send it.'],
    },
  },
  {
    id: '2026-11-23a',
    date: '2026-11-23',
    title: { fr: 'iRemoTech : plus d’iPhone bloqué en mode avion', en: 'iRemoTech: no more iPhone stuck in airplane mode' },
    items: {
      fr: ['Après le changement d’IP, le moteur vérifie à l’écran que le mode avion est vraiment coupé (opérateur visible dans la barre d’état) et renvoie l’ordre sinon. Un iPhone resté en mode avion faisait échouer les publications.'],
      en: ['After the IP change, the engine checks on screen that airplane mode is really off (carrier visible in the status bar) and resends the command otherwise. An iPhone left in airplane mode made posts fail.'],
    },
  },
  {
    id: '2026-11-22t',
    date: '2026-11-22',
    title: { fr: 'Téléchargeur Insta : Reels et photos séparés', en: 'Insta downloader: Reels and photos separated' },
    items: {
      fr: ['Les vidéos téléchargées vont dans le sous-dossier « Reels » et les photos dans « Photos » du dossier choisi.', 'Corrigé : une vidéo pouvait ne pas être enregistrée (création de la miniature bloquée) ; « Voir dans la Banque » affiche maintenant tous les types (le filtre « Images » cachait les vidéos).'],
      en: ['Downloaded videos go to the “Reels” subfolder and photos to “Photos” of the chosen folder.', 'Fixed: a video could fail to be saved (stuck thumbnail); “See in the Bank” now shows all types (the “Images” filter hid videos).'],
    },
  },
  {
    id: '2026-11-22s',
    date: '2026-11-22',
    title: { fr: 'iRemoTech : Instagram ouvert directement (plus d’Apple Music)', en: 'iRemoTech: Instagram opened directly (no more Apple Music)' },
    items: {
      fr: ['iPhones normaux : Instagram est ouvert par l’action iRemoTech « open_app », où que soit son icône (le tap sur l’icône ouvrait parfois Apple Music). L’icône reste le secours, et pour les jailbreaks (sélecteur Crane). Étalonnage du toucher attendu ~12 s.'],
      en: ['Regular iPhones: Instagram is opened with the iRemoTech “open_app” action, wherever its icon is (tapping the icon sometimes opened Apple Music). The icon remains the fallback, and is used for jailbreaks (Crane picker). Touch calibration now waits ~12 s.'],
    },
  },
  {
    id: '2026-11-22r',
    date: '2026-11-22',
    title: { fr: 'iRemoTech : ouverture d’Instagram vérifiée', en: 'iRemoTech: Instagram opening verified' },
    items: {
      fr: ['Si une autre app s’ouvre à la place d’Instagram (ex. Apple Music), le moteur revient à l’accueil, réétalonne le toucher et réessaie.'],
      en: ['If another app opens instead of Instagram (e.g. Apple Music), the engine goes back home, recalibrates touch and tries again.'],
    },
  },
  {
    id: '2026-11-22q',
    date: '2026-11-22',
    title: { fr: 'Descriptions IA : plus de réponse vide', en: 'AI captions: no more empty answers' },
    items: {
      fr: ['Corrigé « aucune description reçue de l’IA » : le modèle qui « raisonne » renvoyait une réponse vide. Une réponse vide passe maintenant au modèle suivant, et les modèles qui écrivent directement sont essayés en premier.'],
      en: ['Fixed “no caption received from the AI”: the “reasoning” model returned an empty answer. An empty answer now moves on to the next model, and models that write directly are tried first.'],
    },
  },
  {
    id: '2026-11-22p',
    date: '2026-11-22',
    title: { fr: 'iRemoTech : durée de scroll aléatoire', en: 'iRemoTech: random scroll length' },
    items: {
      fr: ['Le scroll entre deux posts dure un temps aléatoire à chaque fois : entre 80 % et 180 % du réglage (ex. 3 min → 2,4 à 5,4 min), jamais moins d’1 min.'],
      en: ['Scrolling between two posts lasts a random time each time: between 80% and 180% of the setting (e.g. 3 min → 2.4 to 5.4 min), never under 1 min.'],
    },
  },
  {
    id: '2026-11-22o',
    date: '2026-11-22',
    title: { fr: 'iRemoTech : session sans sortir d’Instagram, localisation fiabilisée', en: 'iRemoTech: session without leaving Instagram, more reliable location' },
    items: {
      fr: [
        'Entre deux posts d’un même compte : plus de sortie d’Instagram, de mode avion ni de réouverture — le scroll démarre directement après le post.',
        'Localisation : alerte iOS « utiliser votre position » refusée automatiquement, fenêtres Instagram fermées, champ « Search » retrouvé même mal lu, et 2e essai si besoin.',
        'Ouverture d’Instagram : le moteur sort aussi de la page des widgets.',
      ],
      en: [
        'Between two posts of the same account: no more leaving Instagram, airplane mode or reopening — scrolling starts right after the post.',
        'Location: iOS “use your location” alert declined automatically, Instagram sheets closed, “Search” field found even when misread, and a 2nd attempt if needed.',
        'Opening Instagram: the engine also leaves the widgets page.',
      ],
    },
  },
  {
    id: '2026-11-22n',
    date: '2026-11-22',
    title: { fr: 'iRemoTech : session = posts par compte', en: 'iRemoTech: session = posts per account' },
    items: {
      fr: ['« Posts par compte » : chaque compte coché publie N fois d’affilée (vidéo, description et lieu différents à chaque fois), avec le scroll entre deux posts — même s’il est seul sur son iPhone.'],
      en: ['“Posts per account”: each ticked account posts N times in a row (different video, caption and place each time), with scrolling between two posts — even if it is alone on its iPhone.'],
    },
  },
  {
    id: '2026-11-22m',
    date: '2026-11-22',
    title: { fr: 'iRemoTech : toujours la dernière vidéo envoyée', en: 'iRemoTech: always the last video sent' },
    items: {
      fr: ['Corrigé : un Reel pouvait partir avec une ancienne vidéo (la pré-sélection d’Instagram). Le moteur tape maintenant toujours la case juste après l’appareil photo = la vidéo qu’on vient d’envoyer.'],
      en: ['Fixed: a Reel could go out with an old video (Instagram’s pre-selection). The engine now always taps the cell right after the camera = the video just sent.'],
    },
  },
  {
    id: '2026-11-22l',
    date: '2026-11-22',
    title: { fr: 'iRemoTech : Setup compte (photo de profil + bio) et Story CTA à usage unique', en: 'iRemoTech: Account setup (profile picture + bio) and single-use CTA Story' },
    items: {
      fr: [
        'Nouvel onglet « Setup compte » : pour chaque compte, une photo de profil unique créée par le générateur rose (dégradé, paillettes, cœurs) et une bio de 3 lignes générée avec le prompt du marché du compte (FR / US / DE), posées sur l’iPhone et vérifiées.',
        'Story CTA : « 🧬 Métadonnées uniques » (chaque photo rendue unique : micro-recadrage + EXIF d’iPhone) et « 🗑 Usage unique » (la photo du dossier est supprimée de la Banque une fois publiée).',
      ],
      en: [
        'New “Account setup” tab: for each account, a unique profile picture from the pink generator (gradient, glitter, hearts) and a 3-line bio generated with the account’s market prompt (FR / US / DE), set on the iPhone and verified.',
        'CTA Story: “🧬 Unique metadata” (each photo made unique: micro-crop + iPhone EXIF) and “🗑 Single use” (the folder photo is deleted from the Bank once posted).',
      ],
    },
  },
  {
    id: '2026-11-22k',
    date: '2026-11-22',
    title: { fr: 'iRemoTech : scroll dans l’onglet Reels', en: 'iRemoTech: scrolling in the Reels tab' },
    items: {
      fr: ['Warm-up et scroll entre deux posts : ouverture du vrai onglet Reels (2e icône, Instagram l’a déplacé) au lieu de Rechercher ; après le scroll d’une session, on reste dans Instagram et le post suivant part bien (testé : 2 Reels d’affilée avec 1 min de scroll).'],
      en: ['Warm-up and scrolling between two posts: opens the real Reels tab (2nd icon, Instagram moved it) instead of Search; after a session scroll we stay in Instagram and the next post goes out (tested: 2 Reels in a row with 1 min of scrolling).'],
    },
  },
  {
    id: '2026-11-22j',
    date: '2026-11-22',
    title: { fr: 'iRemoTech : vrais crédits sur l’Accueil', en: 'iRemoTech: real credits on Home' },
    items: {
      fr: ['Accueil : dépensé ce mois / plafond, actions, images et envois gratuits restants aujourd’hui, utilisation du jour et warm-ups (jetons) du mois. Le solde de jetons n’est pas fourni par l’API iRemoTech.'],
      en: ['Home: spent this month / cap, free actions, frames and uploads left today, today’s usage and this month’s warm-ups (tokens). The token balance is not provided by the iRemoTech API.'],
    },
  },
  {
    id: '2026-11-22i',
    date: '2026-11-22',
    title: { fr: 'iRemoTech : Accueil et Posting regroupé', en: 'iRemoTech: Home and grouped Posting' },
    items: {
      fr: [
        'Nouvelle page Accueil : crédits iRemoTech restants (actions, minutes, captures, envois, remise à zéro), iPhones en ligne, comptes sains / à surveiller / éligibles Trial, comptes créés.',
        'Posting regroupé comme sur GeeLark : sous-onglets 🎬 Reels · 🖼 Carrousel · 📸 Story CTA (la Story n’a plus son entrée à part).',
      ],
      en: [
        'New Home page: remaining iRemoTech credits (actions, minutes, screenshots, uploads, reset), iPhones online, healthy / to-watch / Trial-eligible accounts, created accounts.',
        'Posting grouped like on GeeLark: 🎬 Reels · 🖼 Carousel · 📸 CTA Story sub-tabs (Story no longer has its own entry).',
      ],
    },
  },
  {
    id: '2026-11-22h',
    date: '2026-11-22',
    title: { fr: 'iRemoTech : sessions de posts, crédits restants, éligibilité Trial', en: 'iRemoTech: post sessions, remaining credits, Trial eligibility' },
    items: {
      fr: [
        'Crédits iRemoTech restants affichés en haut : actions, minutes, captures, envois et heure de remise à zéro (mis à jour après chaque lancement).',
        'Session de posts : N posts max par iPhone (1 par défaut) et 3 min par défaut entre deux posts (minimum 1), passées à scroller sur le compte avant son post (évite le flag robot).',
        'Comptes Instagram : badge « Trial ✓ / Pas Trial » d’après le statut iRemoTech (compte professionnel ou non).',
      ],
      en: [
        'Remaining iRemoTech credits shown at the top: actions, minutes, screenshots, uploads and reset time (refreshed after each run).',
        'Post session: N posts max per iPhone (1 by default) and 3 min by default between two posts (minimum 1), spent scrolling the account before its post (avoids the bot flag).',
        'Instagram accounts: “Trial ✓ / No Trial” badge from the iRemoTech status (professional account or not).',
      ],
    },
  },
  {
    id: '2026-11-22g',
    date: '2026-11-22',
    title: { fr: 'Descriptions IA : modèle Groq de secours', en: 'AI captions: fallback Groq model' },
    items: {
      fr: ['Corrigé : « The model llama-3.3-70b-versatile does not exist ». Si Groq retire un modèle, ScaleFlow passe automatiquement au suivant (gpt-oss, Llama 4, Kimi, Qwen…) et retient celui qui marche.'],
      en: ['Fixed: “The model llama-3.3-70b-versatile does not exist”. If Groq retires a model, ScaleFlow automatically switches to the next one (gpt-oss, Llama 4, Kimi, Qwen…) and remembers the one that works.'],
    },
  },
  {
    id: '2026-11-22f',
    date: '2026-11-22',
    title: { fr: 'iRemoTech : localisation selon le marché du compte', en: 'iRemoTech: location based on the account’s market' },
    items: {
      fr: [
        '« 📍 Localisation selon le marché » (Posting › Description auto) : chaque Reel / carrousel reçoit une grande ville du pays du compte (France, USA, Allemagne), choisie au hasard.',
        'Le bon lieu est vérifié : la ligne doit commencer par la ville et porter le pays ou l’État (« Paris, France », jamais « Paris Las Vegas » ni « West Miami »). Sans lieu trouvé, la publication part quand même, sans localisation.',
      ],
      en: [
        '“📍 Location by market” (Posting › Auto caption): each Reel / carousel gets a big city in the account’s country (France, USA, Germany), picked at random.',
        'The right place is verified: the row must start with the city and carry the country or state (“Paris, France”, never “Paris Las Vegas” or “West Miami”). If no place is found, the post still goes out, without location.',
      ],
    },
  },
  {
    id: '2026-11-22e',
    date: '2026-11-22',
    title: { fr: 'iRemoTech : descriptions avec accents et emojis, publication vérifiée', en: 'iRemoTech: captions with accents and emojis, verified posting' },
    items: {
      fr: [
        'Les descriptions avec accents, emojis, ü, ß… sont collées telles quelles (presse-papiers de l’iPhone) : avant, « vous êtes là ou pas ? 🙈 » devenait « vous tes l ou pas ? ».',
        'Après « Share », la publication est vérifiée : la fenêtre « Update on your original audio » est validée, et un Share sans effet n’est plus jamais annoncé comme publié.',
        'Le + d’Instagram ouvre maintenant une feuille « Create » ou le dernier mode utilisé : le moteur passe par « Post », ou ferme la galerie Story rouverte.',
      ],
      en: [
        'Captions with accents, emojis, ü, ß… are pasted exactly (iPhone clipboard): before, “vous êtes là ou pas ? 🙈” became “vous tes l ou pas ?”.',
        'After “Share”, posting is verified: the “Update on your original audio” sheet is confirmed, and a Share with no effect is never reported as posted again.',
        'Instagram’s + now opens a “Create” sheet or the last mode used: the engine goes through “Post”, or closes the reopened Story gallery.',
      ],
    },
  },
  {
    id: '2026-11-22d',
    date: '2026-11-22',
    title: { fr: 'iRemoTech : description de Reel auto selon le marché de chaque compte', en: 'iRemoTech: auto Reel caption based on each account’s market' },
    items: {
      fr: [
        'Posting › Description › « 🤖 Auto par marché » : chaque compte a son marché (🇫🇷 France, 🇺🇸 USA, 🇩🇪 Allemagne) et reçoit au lancement une description de Reel différente, générée par l’IA avec le prompt de SON marché.',
        'Marché par défaut, « Tous en 🇫🇷/🇺🇸/🇩🇪 », aperçu de 5 descriptions et prompt de chaque marché modifiable. Les descriptions sur plusieurs lignes (hashtags dessous) sont tapées telles quelles.',
      ],
      en: [
        'Posting › Caption › “🤖 Auto by market”: each account has its market (🇫🇷 France, 🇺🇸 USA, 🇩🇪 Germany) and gets a different Reel caption at launch, generated by AI with ITS market’s prompt.',
        'Default market, “All in 🇫🇷/🇺🇸/🇩🇪”, 5-caption preview and editable prompt per market. Multi-line captions (hashtags below) are typed as is.',
      ],
    },
  },
  {
    id: '2026-11-22c',
    date: '2026-11-22',
    title: { fr: '« Comptes créés » = simple journal', en: '“Created accounts” = a plain log' },
    items: {
      fr: ['« Comptes créés » n’est plus lié aux containers : identifiant, mot de passe, numéro, pays, date et log de chaque compte créé (copie et export CSV sans iPhone ni container).'],
      en: ['“Created accounts” is no longer tied to containers: username, password, number, country, date and log of each created account (copy and CSV export without iPhone or container).'],
    },
  },
  {
    id: '2026-11-22b',
    date: '2026-11-22',
    title: { fr: 'iRemoTech : statut des comptes vérifié automatiquement', en: 'iRemoTech: account status checked automatically' },
    items: {
      fr: [
        'Nouveau bouton « ✅ Vérifier tous les comptes » (Comptes Instagram) : la vérification du statut iRemoTech est lancée sur tous les comptes, un par un, et le statut s’affiche au fur et à mesure.',
        'Statut automatique (activé par défaut) : ScaleFlow fait relire les comptes de chaque iPhone et revérifier chaque compte par iRemoTech toutes les 24 h — gratuit, jamais pendant une publication.',
      ],
      en: [
        'New “✅ Check all accounts” button (Instagram accounts): the iRemoTech status check is launched on every account, one by one, and the status shows up as results arrive.',
        'Automatic status (on by default): ScaleFlow has iRemoTech re-read each iPhone’s accounts and re-check each account every 24 h — free, never during a post.',
      ],
    },
  },
  {
    id: '2026-11-22a',
    date: '2026-11-22',
    title: { fr: 'iRemoTech : plus de faux « Jailbreak », comptes repris d’iRemoTech', en: 'iRemoTech: no more false “Jailbreak”, accounts taken from iRemoTech' },
    items: {
      fr: [
        'Un iPhone n’est marqué « Jailbreak » que si le sélecteur de containers Crane a vraiment été lu. Une liste douteuse (ancienne détection, saisie à la main) affiche « ❓ À vérifier » : clique ↻ pour relire l’iPhone.',
        'Les comptes déjà lus par iRemoTech (lecture des comptes du tableau de bord) deviennent automatiquement les comptes de l’iPhone, avec leur statut, sans détection à l’écran.',
        'Corrigé : la détection des containers prenait des chiffres d’Instagram (compteurs, pastilles) pour des containers sur un iPhone normal. Elle exige maintenant la ligne « Default » du vrai sélecteur Crane.',
      ],
      en: [
        'An iPhone is marked “Jailbreak” only if the Crane container picker was really read. A doubtful list (old detection, typed by hand) shows “❓ To check”: click ↻ to re-read the iPhone.',
        'Accounts already read by iRemoTech (dashboard account scan) automatically become the iPhone’s accounts, with their status, without on-screen detection.',
        'Fixed: container detection took Instagram numbers (counters, badges) for containers on a regular iPhone. It now requires the “Default” row of the real Crane picker.',
      ],
    },
  },
  {
    id: '2026-11-21m',
    date: '2026-11-21',
    title: { fr: 'Studio : Téléchargeur Insta', en: 'Studio: Insta downloader' },
    items: {
      fr: ['Nouvel outil du Studio « Téléchargeur Insta » : colle un ou plusieurs liens Instagram (Reel, photo, carrousel) — vidéos en .mp4 et photos en .jpg rangées directement dans un dossier de la Banque (« Téléchargements Insta » par défaut), ouvert d’un clic avec « Voir dans la Banque ».'],
      en: ['New Studio tool “Insta downloader”: paste one or more Instagram links (Reel, photo, carousel) — videos as .mp4 and photos as .jpg saved straight into a Bank folder (“Téléchargements Insta” by default), opened in one click with “See in the Bank”.'],
    },
  },
  {
    id: '2026-11-21l',
    date: '2026-11-21',
    title: { fr: 'iRemoTech : containers vérifiés à l’écran', en: 'iRemoTech: containers checked on screen' },
    items: {
      fr: [
        'Création de comptes : ScaleFlow ne se fie plus à la liste « Comptes créés » pour savoir quels containers remplir. Il ouvre chaque container et lit ce qu’il contient vraiment : vide, @compte connecté, ou bloqué (« Confirm you’re human »).',
        'Nouveau bouton « 🔎 Vérifier les containers » (sans rien acheter) ; chaque container affiche son état (@compte / vide / 🤖) et « Cocher les containers vides » s’en sert.',
        'Ouverture d’Instagram plus fiable : si l’iPhone est resté sur la Bibliothèque d’apps, le moteur revient aux pages d’accueil.',
      ],
      en: [
        'Account creation: ScaleFlow no longer relies on the “Created accounts” list to know which containers to fill. It opens each container and reads what it really holds: empty, logged-in @account, or blocked (“Confirm you’re human”).',
        'New “🔎 Check the containers” button (buys nothing); each container shows its state (@account / empty / 🤖) and “Tick the empty containers” uses it.',
        'More reliable Instagram opening: if the iPhone was left on the App Library, the engine goes back to the home pages.',
      ],
    },
  },
  {
    id: '2026-11-21k',
    date: '2026-11-21',
    title: { fr: 'iRemoTech : création de comptes en boucle (option)', en: 'iRemoTech: account creation loop (option)' },
    items: {
      fr: [
        'Nouvelle option « 🔁 Boucle » (Création de comptes, iPhones jailbreakés) : dans chaque container, un compte est créé, rangé dans « Comptes créés », déconnecté (Profil › ☰ › Log out), puis « Create new account » pour le suivant.',
        'Garde-fous : comptes max par container, pause aléatoire entre deux comptes, budget numéros max, mode avion avant chaque compte, et arrêt de l’iPhone au premier refus ou captcha d’Instagram.',
        'Le compte déjà présent dans un container n’est déconnecté que si la case « Déconnecter aussi le compte déjà présent » est cochée.',
      ],
      en: [
        'New “🔁 Loop” option (Account creation, jailbroken iPhones): in each container an account is created, saved in “Created accounts”, logged out (Profile › ☰ › Log out), then “Create new account” for the next one.',
        'Safeguards: max accounts per container, random pause between accounts, max number budget, airplane mode before each account, and the iPhone stops at Instagram’s first refusal or captcha.',
        'The account already in a container is only logged out if “Also log out the account already there” is ticked.',
      ],
    },
  },
  {
    id: '2026-11-21j',
    date: '2026-11-21',
    title: { fr: 'iRemoTech : sticker lien en bas à droite', en: 'iRemoTech: link sticker at the bottom right' },
    items: {
      fr: [
        'Story CTA : le sticker lien est lu à l’écran puis glissé dans le coin bas-droite, et sa position est vérifiée (jusqu’à 3 essais).',
        'Publication depuis l’onglet Profil : la feuille « Create » ouverte par le + est fermée et le moteur repasse par le fil (Story, Reel et carrousel).',
      ],
      en: [
        'CTA Story: the link sticker is read on screen, dragged into the bottom-right corner and its position is checked (up to 3 tries).',
        'Posting from the Profile tab: the “Create” sheet opened by + is closed and the engine goes back through the feed (Story, Reel and carousel).',
      ],
    },
  },
  {
    id: '2026-11-21i',
    date: '2026-11-21',
    title: { fr: 'iRemoTech : Story CTA fiabilisée', en: 'iRemoTech: more reliable CTA Story' },
    items: {
      fr: [
        'Story : la photo choisie est toujours la dernière envoyée (galerie « Add to story » lue par position ; la vignette de la caméra montrait parfois une ancienne photo).',
        'Sticker lien : la puce « Link » est visée sous l’intitulé « Stickers » et l’écran « Add link » est vérifié (URL / Customize) ; s’il n’est pas atteint, rien n’est publié (plus de Story sans lien).',
        'Correction automatique du clavier iOS coupée une fois par iPhone avant les publications (« Clique ici » ne devient plus « Clique I I », légendes françaises intactes).',
        'Fenêtres « Introducing story-to-story sharing » et « Stories archive » fermées seules ; la feuille Musique ouverte par erreur est refermée.',
      ],
      en: [
        'Story: the chosen photo is always the last one sent (“Add to story” gallery read by position; the camera thumbnail sometimes showed an older photo).',
        'Link sticker: the “Link” chip is targeted under the “Stickers” heading and the “Add link” screen is verified (URL / Customize); if it is not reached nothing is published (no more Story without a link).',
        'iOS keyboard auto-correction turned off once per iPhone before posting (“Clique ici” no longer becomes “Clique I I”, French captions stay intact).',
        '“Introducing story-to-story sharing” and “Stories archive” windows closed on their own; the Music sheet opened by mistake is closed again.',
      ],
    },
  },
  {
    id: '2026-11-21h',
    date: '2026-11-21',
    title: { fr: 'iRemoTech : carrousel photo avec musique', en: 'iRemoTech: photo carousel posts with music' },
    items: {
      fr: [
        'Posting › « 🖼 Carrousel photo » : chaque compte coché publie un post de 2 à 6 photos différentes (pool ou dossier de la Banque) avec une légende de la liste.',
        'Les photos sont injectées dans l’ordre puis cochées une à une en sélection multiple ; chaque coche est vérifiée à l’écran avant la suivante (jamais de double tap qui décocherait).',
        'Fenêtres « première fois » d’Instagram passées seules (« Share more », « Find your vibe », « Sharing posts ») ; si Instagram n’a pas accès aux photos, ScaleFlow coche « All Photos » dans les Réglages iOS puis reprend.',
        'ScaleFlow attend la fin de « Posting… » avant de quitter Instagram.',
        '🎵 Musique obligatoire sur le carrousel : la musique suggérée par Instagram est ajoutée (sinon un des premiers morceaux « For you »), vérifiée à l’écran ; sans musique, rien n’est publié. Case « 🎵 Musique (obligatoire) » pour la couper.',
      ],
      en: [
        'Posting › “🖼 Photo carousel”: each checked account publishes a post of 2 to 6 different photos (pool or Bank folder) with a caption from the list.',
        'Photos are injected in order then checked one by one in multiple selection; each check is verified on screen before the next one (never a double tap that would uncheck).',
        'Instagram “first time” windows handled on their own (“Share more”, “Find your vibe”, “Sharing posts”); if Instagram has no photo access, ScaleFlow selects “All Photos” in iOS Settings then resumes.',
        'ScaleFlow waits for “Posting…” to finish before leaving Instagram.',
        '🎵 Music required on carousels: Instagram\'s suggested music is added (otherwise one of the first “For you” tracks) and verified on screen; without music nothing is published. “🎵 Music (required)” checkbox to turn it off.',
      ],
    },
  },
  {
    id: '2026-11-21g',
    date: '2026-11-21',
    title: { fr: 'iRemoTech : un cerveau IA pour les écrans inconnus', en: 'iRemoTech: an AI brain for unknown screens' },
    items: {
      fr: [
        'Quand l’automatisation tombe sur un écran qu’elle ne connaît pas, elle montre la capture à une IA vision (clé Groq de l’espace, Réglages › IA) qui choisit le bon bouton parmi ceux lus à l’écran, avec sa raison dans le journal (« 🧠 IA : … »).',
        'Garde-fous codés en dur : jamais « Allow » contacts / notifications / localisation, jamais « Follow », supprimer, se déconnecter ni payer ; captcha → container suivant.',
        'Utilisé en fin de création de compte et pour revenir au fil Instagram depuis n’importe quel écran.',
        'Posting : l’éditeur vidéo (Audio / Text / Captions, « Next → » en bas à droite) est reconnu et passé à coup sûr (bouton repéré à sa couleur, vérifié, double tap si besoin).',
        'Mode avion seulement hors d’Instagram : ScaleFlow revient sur l’écran d’accueil avant de couper le réseau, puis ouvre Instagram sur le compte / container suivant.',
        'Bascule de compte : si Instagram demande une vérification humaine ou revient sur « Join Instagram », le compte est passé (journal clair) au lieu de tourner en rond.',
        'Story : le tiroir des stickers est vérifié avant de taper « link » (plus de « Link » écrit en texte quand l’icône est décalée : l’outil Texte est refermé sans rien écrire et l’icône suivante est essayée) ; le sticker lien est glissé plus bas à droite.',
      ],
      en: [
        'When the automation hits a screen it does not know, it shows the screenshot to a vision AI (the workspace Groq key, Settings › AI) that picks the right button among those read on screen, with its reason in the log (“🧠 AI: …”).',
        'Hard-coded guardrails: never “Allow” contacts / notifications / location, never “Follow”, delete, log out or pay; captcha → next container.',
        'Used at the end of account creation and to get back to the Instagram feed from any screen.',
        'Posting: the video editor (Audio / Text / Captions, “Next →” at the bottom right) is recognised and passed reliably (button found by its colour, checked, double tap if needed).',
        'Airplane mode only outside Instagram: ScaleFlow goes back to the home screen before cutting the network, then opens Instagram on the next account / container.',
        'Account switch: if Instagram asks for a human check or goes back to “Join Instagram”, the account is skipped (clear log) instead of looping.',
        'Story: the sticker tray is checked before typing “link” (no more “Link” written as text when the icon is offset: the Text tool is closed without typing and the next icon is tried); the link sticker is dragged further to the bottom right.',
      ],
    },
  },
  {
    id: '2026-11-21f',
    date: '2026-11-21',
    title: { fr: 'iRemoTech : comptes signalés en rouge, faux comptes retirés', en: 'iRemoTech: flagged accounts in red, fake accounts removed' },
    items: {
      fr: [
        '« ! » rouge sur les comptes signalés par le statut iRemoTech (non recommandé aux non-abonnés, contenu supprimé…) : dans l’étape « Où ? » et dans Comptes Instagram.',
        'Les lignes « 1 notification », « 3 likes and 4 more »… sous un compte ne sont plus prises pour des comptes ; ceux déjà enregistrés sont retirés automatiquement.',
      ],
      en: [
        'Red “!” on accounts flagged by the iRemoTech status (not recommended to non-followers, removed content…): in the “Where?” step and in Instagram accounts.',
        'The “1 notification”, “3 likes and 4 more”… lines under an account are no longer taken for accounts; those already saved are removed automatically.',
      ],
    },
  },
  {
    id: '2026-11-21e',
    date: '2026-11-21',
    title: { fr: 'Comptes Instagram : vue compacte pour beaucoup d’iPhones', en: 'Instagram accounts: compact view for many iPhones' },
    items: {
      fr: [
        'Une ligne par compte (photo, posts, abonnés, abonnements, statut, activité), groupes par iPhone repliables ou liste simple, filtre par iPhone.',
        'Les iPhones sans compte connu sont regroupés en une seule ligne en bas.',
        'Posts / abonnés / abonnements lus directement sur l’écran de l’iPhone (bouton « 📊 Relire », et à chaque posting).',
        '« Monétisation » n’est plus compté comme un problème : c’est juste un compte non professionnel.',
        'Étape « Où ? » (Posting, Story, Warm-up) : une ligne par iPhone au lieu de grandes cartes, recherche d’un iPhone ou d’un compte, iPhones pas encore détectés masqués.',
      ],
      en: [
        'One line per account (picture, posts, followers, following, status, activity), collapsible groups per iPhone or a plain list, iPhone filter.',
        'iPhones with no known account are grouped into a single line at the bottom.',
        'Posts / followers / following read directly on the iPhone screen (“📊 Re-read” button, and on every post).',
        '“Monetization” no longer counts as a problem: it just means a non-professional account.',
        '“Where?” step (Posting, Story, Warm-up): one line per iPhone instead of big cards, search for an iPhone or an account, iPhones not detected yet hidden.',
      ],
    },
  },
  {
    id: '2026-11-21d',
    date: '2026-11-21',
    title: { fr: 'iRemoTech : sélection des comptes corrigée, identifiants visibles', en: 'iRemoTech: account selection fixed, credentials shown' },
    items: {
      fr: [
        'Cliquer sur un compte ne sélectionne plus tous les comptes de l’iPhone : seulement celui-là. La case de l’iPhone coche / décoche tout (état « – » si partiel).',
        'Création de comptes : seuls les iPhones jailbreakés sont proposés.',
        'Comptes créés : identifiant et mot de passe dans deux colonnes (copie en un clic, clé 2FA si présente) et bouton « Importer des comptes » (identifiant:motdepasse[:2FA]).',
        'Comptes Instagram : mot de passe affiché pour les comptes connus ; publications / abonnés aussi relus via le relais iRemoTech quand la fonction serveur n’est pas disponible.',
      ],
      en: [
        'Clicking an account no longer selects every account of the iPhone: only that one. The iPhone box ticks / unticks everything (“–” when partial).',
        'Account creation: only jailbroken iPhones are offered.',
        'Created accounts: username and password in two columns (one-click copy, 2FA key if any) and an “Import accounts” button (username:password[:2FA]).',
        'Instagram accounts: password shown for known accounts; posts / followers also read through the iRemoTech relay when the server function is unavailable.',
      ],
    },
  },
  {
    id: '2026-11-21c',
    date: '2026-11-21',
    title: { fr: 'iRemoTech : nouvel onglet « Comptes Instagram »', en: 'iRemoTech: new “Instagram accounts” tab' },
    items: {
      fr: [
        'Tous les comptes de tes iPhones, rangés par iPhone : photo, publications, abonnés, abonnements, statut Instagram et derniers warm-ups.',
        'Scan des comptes par iRemoTech (sur un iPhone ou tous) : les comptes trouvés deviennent des cibles de posting sur les iPhones normaux.',
        'Vérifier le statut (6 indicateurs : non recommandé aux non-abonnés, contenu supprimé…) et lancer des warm-ups iRemoTech (5 à 20 min), à l’unité ou en lot.',
        'Tout est relu depuis l’historique iRemoTech : partagé avec toute l’équipe.',
      ],
      en: [
        'All the accounts on your iPhones, grouped by iPhone: picture, posts, followers, following, Instagram status and latest warm-ups.',
        'Account scan by iRemoTech (one iPhone or all): accounts found become posting targets on regular iPhones.',
        'Check the status (6 indicators: not recommended to non-followers, removed content…) and start iRemoTech warm-ups (5 to 20 min), one by one or in bulk.',
        'Everything is read back from the iRemoTech history: shared with the whole team.',
      ],
    },
  },
  {
    id: '2026-11-21b',
    date: '2026-11-21',
    title: { fr: 'iRemoTech : iPhones normaux et jailbreakés bien distingués', en: 'iRemoTech: regular and jailbroken iPhones clearly told apart' },
    items: {
      fr: [
        'Chaque iPhone affiche son type : « 📱 iPhone normal » (comptes Instagram connectés) ou « 🔓 Jailbreak » (containers Crane), et compte ses cibles dans la bonne unité.',
        '« Détecter » va directement à la bonne méthode une fois le type connu (plus de recherche de containers inutile sur un iPhone normal) ; à la 1re détection, il essaie Crane puis lit les comptes.',
        'Résumés « 3 containers · 2 comptes » dans les étapes ; la création de comptes indique que les iPhones normaux n’y servent pas.',
      ],
      en: [
        'Each iPhone shows its type: “📱 Regular iPhone” (logged-in Instagram accounts) or “🔓 Jailbreak” (Crane containers), and counts its targets in the right unit.',
        '“Detect” goes straight to the right method once the type is known (no more useless container search on a regular iPhone); on the first detection it tries Crane, then reads the accounts.',
        '“3 containers · 2 accounts” summaries in the steps; account creation says regular iPhones are not used for it.',
      ],
    },
  },
  {
    id: '2026-11-21a',
    date: '2026-11-21',
    title: { fr: 'iRemoTech : posting sur iPhones normaux avec plusieurs comptes', en: 'iRemoTech: posting on regular iPhones with several accounts' },
    items: {
      fr: [
        '« 🔍 Détecter » sur un iPhone non jailbreaké lit les comptes Instagram connectés (Profil → nom en haut) et les ajoute comme cibles « @nom ».',
        'Posting, Story et Warm-up : pour une cible « @nom », ScaleFlow bascule sur ce compte et vérifie qu’il est bien actif (coche bleue) avant de publier.',
        'La création de comptes ignore les iPhones non jailbreakés.',
        'Posting sur iPhone normal fiabilisé : popup « Allow iRemotech … ifconfig.me » autorisée, attente du réseau après le mode avion, accès aux photos accordé (« Allow Full Access »), autres alertes iOS gérées, retour automatique au fil (créateur, Reel plein écran, popup « shared as reels »), dernière vidéo choisie par sa durée (la 1re case est l’appareil photo), « Next » en haut à droite.',
      ],
      en: [
        '“🔍 Detect” on a non-jailbroken iPhone reads the logged-in Instagram accounts (Profile → name at the top) and adds them as “@name” targets.',
        'Posting, Story and Warm-up: for an “@name” target, ScaleFlow switches to that account and checks it is active (blue tick) before posting.',
        'Account creation skips non-jailbroken iPhones.',
        'More reliable posting on regular iPhones: “Allow iRemotech … ifconfig.me” popup allowed, wait for the network after airplane mode, photo access granted (“Allow Full Access”), other iOS alerts handled, automatic return to the feed (creator, full-screen Reel, “shared as reels” popup), latest video picked by its duration (the first cell is the camera), “Next” at the top right.',
      ],
    },
  },
  {
    id: '2026-11-20g',
    date: '2026-11-20',
    title: { fr: 'iRemoTech : création de comptes testée en vrai et corrigée', en: 'iRemoTech: account creation tested live and fixed' },
    items: {
      fr: [
        'Détection des containers : la liste est lue sans faire défiler le sélecteur (un défilement ouvrait un container au hasard). Le bon container est ouvert, et on vérifie que le sélecteur s’est bien fermé.',
        'Un container dont l’inscription avait été commencée puis abandonnée est reconnu comme vierge et repris à l’écran du numéro.',
        'Le nom d’utilisateur choisi est bien saisi ; si Instagram garde sa propre suggestion, c’est celle-ci qui est enregistrée dans les identifiants.',
        'Refus d’Instagram (« We couldn’t create an account for you ») détecté : le compte n’est plus marqué créé, et aucun autre numéro n’est acheté pour ce container.',
        'Écran des cookies accepté automatiquement (Instagram redémarré s’il ne répond pas).',
        'Mode avion : l’arrêt du mode avion est renvoyé jusqu’à ce qu’iRemoTech l’accepte (il pouvait rester activé).',
        'Prix max SMSPool par défaut : 1 $ (un numéro USA coûte environ 0,42 $).',
        'Après un essai raté, le container restait sur l’écran du code : il est maintenant remis à zéro (« Stop creating account ») avant le numéro suivant.',
        'Page « Create a password » : le champ est visé au bon endroit (plus la ligne d’erreur), le mot de passe est bien saisi.',
        'Création de comptes : mode avion (nouvelle IP) TOUJOURS fait avant chaque container.',
        'Fin d’inscription pilotée par l’écran : chaque écran connu a son action (popups iOS « Don’t Allow », galerie photo, Skip en haut ou en bas, cookies, « Save login info »…) jusqu’au fil Instagram prêt à poster ; on ne quitte plus le container en cours de route.',
        'Vérification humaine (« Confirm you’re human ») : pas résolue, on passe au container suivant.',
        '« Follow 5 or more people » sans Skip : tous les comptes pré-cochés sont décochés puis « Next ».',
        'Comptes créés : la clé 2FA (si activée) est copiée au format username:password:2fa et exportée en CSV.',
        'Si le mot de passe n’est pas pris, ScaleFlow retape le champ (3 essais) au lieu de continuer à l’aveugle ; sinon le compte est marqué échoué. Fini les comptes « password:… » marqués créés à tort.',
      ],
      en: [
        'Container detection: the list is read without scrolling the picker (scrolling opened a random container). The right container is opened, and we check that the picker actually closed.',
        'A container whose signup was started then abandoned is recognised as blank and resumed at the phone number screen.',
        'The chosen username is now typed correctly; if Instagram keeps its own suggestion, that one is saved in the credentials.',
        'Instagram refusal (“We couldn’t create an account for you”) detected: the account is no longer marked as created, and no other number is bought for that container.',
        'Cookie screen accepted automatically (Instagram restarted if it does not respond).',
        'Airplane mode: turning airplane mode off is resent until iRemoTech accepts it (it could stay on).',
        'Default SMSPool max price: $1 (a US number costs about $0.42).',
        'After a failed attempt, the container stayed on the code screen: it is now reset (“Stop creating account”) before the next number.',
        '“Create a password” page: the field is targeted at the right place (no longer the error line), the password is typed correctly.',
        'Account creation: airplane mode (new IP) ALWAYS done before each container.',
        'Screen-driven end of signup: each known screen has its action (iOS “Don’t Allow” popups, photo gallery, Skip at the top or bottom, cookies, “Save login info”…) until the Instagram feed is ready to post; the container is no longer left midway.',
        'Human check (“Confirm you’re human”): not solved, we move to the next container.',
        '“Follow 5 or more people” without Skip: every pre-ticked account is unticked, then “Next”.',
        'Created accounts: the 2FA key (if enabled) is copied as username:password:2fa and exported to CSV.',
        'If the password is not taken, ScaleFlow types the field again (3 attempts) instead of carrying on blind; otherwise the account is marked failed. No more “password:…” accounts wrongly marked as created.',
      ],
    },
  },
  {
    id: '2026-11-20f',
    date: '2026-11-20',
    title: { fr: 'iRemoTech : nouvelle IP par le mode avion natif', en: 'iRemoTech: new IP through native airplane mode' },
    items: {
      fr: ['La rotation d’IP entre deux containers utilise maintenant l’action « mode avion » d’iRemoTech (plus de Centre de contrôle à ouvrir à l’écran) : plus rapide et plus fiable. L’IP est lue avant et après, et le journal prévient si elle n’a pas changé. Ancienne méthode en secours si l’action est refusée.'],
      en: ['IP rotation between two containers now uses iRemoTech’s “airplane mode” action (no more opening the Control Center on screen): faster and more reliable. The IP is read before and after, and the log warns if it did not change. The old method is the fallback if the action is refused.'],
    },
  },
  {
    id: '2026-11-20e',
    date: '2026-11-20',
    title: { fr: 'iRemoTech : iPhones de nouveau « en ligne » + champ pour la clé', en: 'iRemoTech: iPhones “online” again + a field for the key' },
    items: {
      fr: ['iRemoTech ne renvoie plus l’état des iPhones : ScaleFlow les croyait tous hors ligne (« 0 en ligne »). Ils sont maintenant considérés joignables, et le nom que tu leur as donné dans iRemoTech est affiché.', 'Nouveau bouton « ⚙ Clé iRemoTech » (étape 1) : colle ta clé, ScaleFlow la vérifie (nombre d’iPhones trouvés) puis l’enregistre pour toi et pour l’agence.'],
      en: ['iRemoTech no longer returns the iPhones’ state: ScaleFlow thought they were all offline (“0 online”). They are now considered reachable, and the name you gave them in iRemoTech is shown.', 'New “⚙ iRemoTech key” button (step 1): paste your key, ScaleFlow checks it (number of iPhones found) then saves it for you and for the agency.'],
    },
  },
  {
    id: '2026-11-20d',
    date: '2026-11-20',
    title: { fr: 'iRemoTech : tous les iPhones de l’agence', en: 'iRemoTech: every agency iPhone' },
    items: {
      fr: ['Dans une agence, ScaleFlow utilise maintenant la clé iRemoTech de l’agence en priorité : une ancienne clé perso ne cache plus les nouveaux iPhones. Bouton « ↻ Actualiser » et rappel de la clé utilisée (4 derniers caractères) pour voir tout de suite ce qui est chargé.'],
      en: ['In an agency, ScaleFlow now uses the agency’s iRemoTech key first: an old personal key no longer hides new iPhones. “↻ Refresh” button and a reminder of the key in use (last 4 characters) to see right away what is loaded.'],
    },
  },
  {
    id: '2026-11-20c',
    date: '2026-11-20',
    title: { fr: 'iRemoTech refait pour être ultra simple', en: 'iRemoTech redesigned to be dead simple' },
    items: {
      fr: ['Chaque onglet se lit en étapes numérotées : 1 · Où ? (tes iPhones en cartes, avec leurs containers à cocher et « Détecter »), 2 · Quoi ?, puis Lancer (résumé de ce qui va se passer, options en clair, gros bouton).', 'Cocher un iPhone coche tous ses containers ; « Tous les iPhones en ligne » sélectionne tout d’un clic.', 'Pendant un lancement : une ligne par container avec son statut (en cours, réussi, échec, passé) et sa dernière étape ; le journal détaillé reste disponible.'],
      en: ['Every tab reads as numbered steps: 1 · Where? (your iPhones as cards, with their containers to tick and “Detect”), 2 · What?, then Launch (summary of what will happen, plain options, big button).', 'Ticking an iPhone ticks all its containers; “All online iPhones” selects everything in one click.', 'During a run: one line per container with its status (running, done, failed, skipped) and its last step; the detailed log is still there.'],
    },
  },
  {
    id: '2026-11-20b',
    date: '2026-11-20',
    title: { fr: 'iRemoTech : containers détectés automatiquement', en: 'iRemoTech: containers detected automatically' },
    items: {
      fr: ['Bouton « 🔍 Détecter » sur chaque iPhone : ScaleFlow ouvre le sélecteur Crane, lit tous les containers (Default, 1, 2, 3…) et met la liste à jour, sans rien taper.', 'Création de compte « Tout auto » (activé par défaut) : choisis tes iPhones et lance, ScaleFlow détecte les containers puis crée un compte dans chacun de ceux qui n’en ont pas encore.'],
      en: ['“🔍 Detect” button on each iPhone: ScaleFlow opens the Crane picker, reads every container (Default, 1, 2, 3…) and updates the list, nothing to type.', '“Fully automatic” account creation (on by default): pick your iPhones and launch, ScaleFlow detects the containers then creates an account in each one that doesn’t have one yet.'],
    },
  },
  {
    id: '2026-11-20',
    date: '2026-11-20',
    title: { fr: 'iRemoTech : création de comptes container par container, sans gaspiller de numéros', en: 'iRemoTech: account creation container by container, without wasting numbers' },
    items: {
      fr: ['Chaque iPhone enchaîne ses containers : un compte créé, puis le container suivant, jusqu’au dernier. Avec « Téléphones en parallèle », tous les iPhones avancent en même temps.', 'Un container déjà connecté est repéré AVANT l’achat du numéro et passé (avant, un numéro était acheté puis annulé en boucle).', 'Nombre d’essais maximum par container (3 par défaut) puis container suivant, au lieu de réessayer sans fin. Bouton « Cocher les containers sans compte » pour remplir d’un coup tous les containers vides. Bilan en fin de série.'],
      en: ['Each iPhone goes through its containers: one account created, then the next container, up to the last one. With “Phones in parallel”, all iPhones move forward at the same time.', 'A container that is already logged in is detected BEFORE buying a number and skipped (before, a number was bought then cancelled in a loop).', 'Max attempts per container (3 by default) then next container, instead of retrying forever. “Tick the containers without an account” button to fill every empty container at once. Summary at the end.'],
    },
  },
  {
    id: '2026-11-19',
    date: '2026-11-19',
    title: { fr: 'Genjutsu : tes propres presets de prompt', en: 'Genjutsu: your own prompt presets' },
    items: {
      fr: ['Écris ou modifie un prompt, puis « Enregistrer ce prompt comme preset » : il apparaît dans le menu Prompt (« Presets de l’équipe ») pour toute l’agence. Même nom = preset remplacé (avec confirmation) ; « Supprimer ce preset » pour l’enlever.'],
      en: ['Write or edit a prompt, then “Save this prompt as a preset”: it shows up in the Prompt menu (“Team presets”) for the whole agency. Same name = preset replaced (after confirmation); “Delete this preset” removes it.'],
    },
  },
  {
    id: '2026-11-18b',
    date: '2026-11-18',
    title: { fr: 'Spoof : l’original est toujours gardé', en: 'Spoof: the original is always kept' },
    items: {
      fr: ['Genjutsu : quand le spoof est activé, la vidéo d’origine est maintenant rangée dans la Banque en plus des versions spoofées (avant, seules les versions y allaient). Aucun outil de spoof ne supprime ni ne remplace l’original.'],
      en: ['Genjutsu: when spoofing is on, the original video is now saved to the Library on top of the spoofed versions (before, only the versions were saved). No spoof tool ever deletes or replaces the original.'],
    },
  },
  {
    id: '2026-11-18',
    date: '2026-11-18',
    title: { fr: 'Banque : spoofer une image en plusieurs copies', en: 'Library: spoof an image into several copies' },
    items: {
      fr: ['Dans la Banque, sélectionne une ou plusieurs images (ou vidéos) puis « Spoofer en copies » : choisis le nombre de copies (jusqu’à 20 par média), l’appareil (aléatoire par défaut, un différent par copie) et la position GPS. Chaque copie est unique et arrive dans le même dossier que l’original.'],
      en: ['In the Library, select one or more images (or videos) then “Spoof into copies”: choose how many copies (up to 20 per media), the device (random by default, a different one per copy) and the GPS location. Each copy is unique and lands in the same folder as the original.'],
    },
  },
  {
    id: '2026-11-15b',
    date: '2026-11-15',
    title: { fr: 'DuoPlus : publication de Reels et création de comptes', en: 'DuoPlus: Reels posting and account creation' },
    items: {
      fr: ['Publier des Reels sur tes téléphones DuoPlus : vidéos de la Banque (une par téléphone), légende avec accents et emojis, ville propre à chaque compte. Les téléphones éteints peuvent être allumés pour l’occasion puis éteints à la fin. Mode « Test sans publier » pour tout vérifier avant.', 'Créer des comptes Instagram (bêta) : numéro US acheté sur SMSPool, code SMS saisi tout seul, mot de passe, date de naissance et nom générés. Le numéro est annulé et remboursé si le SMS n’arrive pas.'],
      en: ['Post Reels on your DuoPlus phones: Library videos (one per phone), caption with accents and emojis, a city per account. Phones that are off can be turned on for the run and turned off at the end. “Test without posting” mode to check everything first.', 'Create Instagram accounts (beta): US number bought on SMSPool, SMS code entered automatically, generated password, birthday and name. The number is cancelled and refunded if the SMS does not arrive.'],
    },
  },
  {
    id: '2026-11-15',
    date: '2026-11-15',
    title: { fr: 'DuoPlus dans l’espace Blowsome', en: 'DuoPlus in the Blowsome workspace' },
    items: {
      fr: ['Nouvel onglet DuoPlus (Blowsome › Parc) : relie ton compte DuoPlus avec sa clé API (gardée sur le serveur, jamais dans le navigateur), vois tous tes téléphones virtuels et leur état, allume-les ou éteins-les, un par un ou en groupe. Les admins peuvent envoyer une commande ADB de test.'],
      en: ['New DuoPlus tab (Blowsome › Farm): link your DuoPlus account with its API key (kept on the server, never in the browser), see all your virtual phones and their state, turn them on or off one by one or in bulk. Admins can send a test ADB command.'],
    },
  },
  {
    id: '2026-11-14b',
    date: '2026-11-14',
    title: { fr: 'WAN 3.0 : nouveau prompt par défaut', en: 'WAN 3.0: new default prompt' },
    items: {
      fr: ['Le prompt automatique de WAN 3.0 (une modèle) est celui de l’équipe : remplacement complet du personnage, fidélité stricte à la vidéo (gestes, angles, tenue et niveau de couverture), textes de la vidéo gardés, seuls les filigranes et logos retirés. « Garder les textes écrits de la vidéo » est maintenant coché par défaut.'],
      en: ['The automatic WAN 3.0 prompt (one model) is now the team’s: full character replacement, strict fidelity to the video (gestures, angles, outfit and level of coverage), on-screen texts kept, only watermarks and logos removed. “Keep the on-screen texts” is now ticked by default.'],
    },
  },
  {
    id: '2026-11-14',
    date: '2026-11-14',
    title: { fr: 'Genjutsu : même rangement des modèles pour toute l’agence', en: 'Genjutsu: same model layout for the whole agency' },
    items: {
      fr: ['Les mini-dossiers de modèles (« Modèle 1 · 5 »…) et les modèles masquées sont maintenant partagés dans l’espace : tous les membres de l’agence voient le même rangement, mis à jour toutes les minutes. Le rangement déjà fait sur un ordinateur est envoyé à l’espace à la première ouverture.', 'Les liens Instagram collés sans « https:// » (instagram.com/reel/…, www.instagram.com/…, instagr.am/…) sont acceptés.'],
      en: ['Model folders (“Model 1 · 5”…) and hidden models are now shared in the workspace: every member of the agency sees the same layout, refreshed every minute. A layout already made on a computer is sent to the workspace the first time it opens.', 'Instagram links pasted without “https://” (instagram.com/reel/…, www.instagram.com/…, instagr.am/…) are accepted.'],
    },
  },
  {
    id: '2026-11-12b',
    date: '2026-11-12',
    title: { fr: 'Téléchargements réparés et au format iPhone', en: 'Downloads fixed, in iPhone format' },
    items: {
      fr: ['Les médias téléchargés depuis la Banque (un par un, dans un dossier ou en ZIP) sont nommés comme sur un iPhone : IMG_4821.MOV, IMG_4822.JPG… avec des numéros qui se suivent.', 'Gros téléchargements réparés (dossier et ZIP) : un fichier dont la connexion se bloque est relancé tout seul au lieu de geler tout le lot, et un refus passager du stockage est réessayé (jusqu’à 4 fois). Sur Brave, Firefox ou Safari, plus de 10 fichiers partent automatiquement en ZIP.'],
      en: ['Media downloaded from the Library (one by one, to a folder or as a ZIP) are named like on an iPhone: IMG_4821.MOV, IMG_4822.JPG… with consecutive numbers.', 'Large downloads fixed (folder and ZIP): a file whose connection stalls is restarted on its own instead of freezing the whole batch, and a temporary storage refusal is retried (up to 4 times). On Brave, Firefox or Safari, more than 10 files go into a ZIP automatically.'],
    },
  },
  {
    id: '2026-11-12',
    date: '2026-11-12',
    title: { fr: 'WAN 3.0 : vidéos de plus de 15 s coupées automatiquement', en: 'WAN 3.0: videos over 15s trimmed automatically' },
    items: {
      fr: ['Une vidéo de référence de plus de 15 s n’est plus refusée : ScaleFlow garde ses 15 premières secondes et lance la génération. La carte du résultat indique « Coupée à 15 s ».'],
      en: ['A reference video longer than 15s is no longer rejected: ScaleFlow keeps its first 15 seconds and starts the generation. The result card shows “Trimmed to 15s”.'],
    },
  },
  {
    id: '2026-11-10b',
    date: '2026-11-10',
    title: { fr: 'Reels Facebook sur tes Pages, sans téléphone', en: 'Facebook Reels on your Pages, no phone needed' },
    items: {
      fr: [
        'Publication › Reels Facebook : connecte tes Pages Facebook, choisis des vidéos de la Banque et publie sur toutes les Pages en même temps, par l’API officielle de Meta.',
        'Une vidéo différente par Page ou toutes les vidéos sur chaque Page ; commentaire automatique posté sous chaque Reel ; suivi en direct et crédits remboursés en cas d’échec.',
      ],
      en: [
        'Publishing › Facebook Reels: connect your Facebook Pages, pick videos from the Library and publish to every Page at once through Meta’s official API.',
        'A different video per Page or every video on each Page; an automatic comment posted under each Reel; live tracking and credits refunded on failure.',
      ],
    },
  },
  {
    id: '2026-11-10',
    date: '2026-11-10',
    title: { fr: 'Interface plus nette', en: 'A cleaner interface' },
    items: {
      fr: [
        'Le bandeau de mise à jour tient sur une seule ligne (au lieu d’un bloc en haut de chaque page).',
        'Auto-contenu, Genjutsu et iRemoTech ont les mêmes grands titres que le reste de l’app ; petits textes gris plus lisibles ; chargements animés.',
      ],
      en: [
        'The update bar now fits on a single line (instead of a block at the top of every page).',
        'Auto-content, Genjutsu and iRemoTech use the same large titles as the rest of the app; small grey text is easier to read; animated loading states.',
      ],
    },
  },
  {
    id: '2026-11-09',
    date: '2026-11-09',
    title: { fr: '🎵 Banque unique avec les sons, favoris, et son remplacé dans Auto-contenu', en: '🎵 One library with sounds, favorites, and sound replacement in Auto-content' },
    items: {
      fr: [
        'Banque : une seule liste « Médias » (vidéos, images et sons ensemble) avec un filtre Tout / Vidéos / Images / Sons et un badge de type sur chaque vignette. Tu peux maintenant importer des sons (mp3, m4a, wav…).',
        'Favoris ★ : étoile sur chaque média (Banque et sélecteurs) et dossier « Favoris » ; clic droit sur un dossier → « Épingler en favori » : il apparaît en premier partout. Partagé avec toute l’équipe.',
        'Sélecteur de la Banque plus simple : seulement les sous-dossiers du dossier ouvert, un fil « Banque › US › Modèle 1 », et le dernier dossier ouvert est retenu.',
        'Auto-contenu : nouvelle option « Remplacer le son » — le son d’origine est coupé et remplacé par un son de ta banque (sons choisis ou dossier de sons, aléatoire ou dans l’ordre, volume réglable), un son différent par variante.',
        'Sécurité posting : un sélecteur de vidéos ne propose plus jamais d’images ni de sons (avant, une banque sans vidéo affichait tout).',
      ],
      en: [
        'Library: a single “Media” list (videos, images and sounds together) with an All / Videos / Images / Sounds filter and a type badge on each tile. You can now import sounds (mp3, m4a, wav…).',
        'Favorites ★: a star on every media (Library and pickers) and a “Favorites” folder; right-click a folder → “Pin as favorite”: it shows first everywhere. Shared with the whole team.',
        'Simpler Library picker: only the subfolders of the open folder, a “Library › US › Model 1” trail, and the last opened folder is remembered.',
        'Auto-content: new “Replace the sound” option — the original sound is muted and replaced by a sound from your library (chosen sounds or a sounds folder, random or in order, adjustable volume), a different sound per variant.',
        'Posting safety: a video picker never offers images or sounds anymore (before, a library with no videos showed everything).',
      ],
    },
  },
  {
    id: '2026-11-08',
    date: '2026-11-08',
    title: { fr: '✨ Genjutsu : moteur WAN 3.0, mode duo et crédits affichés', en: '✨ Genjutsu: WAN 3.0 engine, duo mode and credits shown' },
    items: {
      fr: [
        'Nouveau moteur WAN 3.0 (≈ 35 % moins cher) à côté de Genjutsu : photo de la modèle + vidéo de référence de 15 s max, rendu de la même durée, 9:16.',
        'Mode duo : 2 filles à l’écran — modèle 1 à gauche, modèle 2 à droite.',
        'Crédits : coût estimé sur le bouton Lancer, et crédits réellement utilisés affichés sur chaque vidéo.',
        'WAN 3.0 est maintenant le moteur par défaut, et le spoof est réglé par défaut sur 🇩🇪 Allemagne (aléatoire : un point au hasard n’importe où dans le pays) — nouvelle localisation aussi disponible dans le Studio et Auto-contenu.',
      ],
      en: [
        'New WAN 3.0 engine (≈ 35% cheaper) next to Genjutsu: model photo + reference video up to 15s, same-length render, 9:16.',
        'Duo mode: 2 girls on screen — model 1 on the left, model 2 on the right.',
        'Credits: estimated cost on the Launch button, and the credits actually used shown on each video.',
        'WAN 3.0 is now the default engine, and spoofing defaults to 🇩🇪 Germany (random: a random point anywhere in the country) — the new location is also available in the Studio and Auto-content.',
      ],
    },
  },
  {
    id: '2026-11-07',
    date: '2026-11-07',
    title: { fr: '🎙 Auto-contenu : le pool de légendes choisi selon la voix', en: '🎙 Auto-content: caption pool picked from the voice' },
    items: {
      fr: ['Nouvelle option « Pool selon la voix » : ScaleFlow détecte si c’est un homme ou une femme qui parle en premier dans chaque vidéo (avec la clé Groq, seules les vraies paroles comptent, la musique est ignorée ; si la voix n’est pas nette, c’est la personne qu’on voit le plus à l’écran qui décide) et prend le pool de légendes qui va avec — chaque vidéo a toujours une légende. Chaque vidéo peut aussi être mise à la main en version Homme ou Femme (ou « Tout » d’un coup) : le choix passe avant la détection et reste gardé.'],
      en: ['New “Pool by voice” option: ScaleFlow detects whether a man or a woman speaks first in each video (with the Groq key, only real speech counts, music is ignored; if the voice is unclear, the person seen most on screen decides) and uses the matching caption pool — every video always gets a caption. Each video can also be set by hand to the Male or Female version (or “All” at once): the choice overrides detection and is remembered.'],
    },
  },
  {
    id: '2026-11-04',
    date: '2026-11-04',
    title: { fr: '📸 Photos HEIC converties en JPG automatiquement', en: '📸 HEIC photos converted to JPG automatically' },
    items: {
      fr: ['Les photos iPhone (.heic / .heif) importées dans la Banque, le Studio ou un sélecteur sont converties en JPG toutes seules — plus besoin de passer par un site de conversion.'],
      en: ['iPhone photos (.heic / .heif) imported into the Bank, the Studio or a picker are converted to JPG automatically — no conversion website needed.'],
    },
  },
  {
    id: '2026-11-01',
    date: '2026-11-01',
    title: { fr: '✂️ Spoof : micro-coupe début/fin · variantes par vidéo', en: '✂️ Spoof: start/end micro-trim · variants per video' },
    items: {
      fr: [
        'Le spoof coupe maintenant au hasard 0,1 à 0,8 s au début ET à la fin de chaque version (Studio, Genjutsu et API) : chaque copie a sa propre durée.',
        'Studio (spoof, remix, photos) : un compteur « − ×3 + » sous chaque vidéo pour choisir son nombre de variantes ; sinon le réglage commun s’applique.',
      ],
      en: [
        'Spoof now randomly trims 0.1 to 0.8 s at the start AND end of each version (Studio, Genjutsu and API): every copy has its own length.',
        'Studio (spoof, remix, photos): a “− ×3 +” counter under each video to set its own number of variants; otherwise the common setting applies.',
      ],
    },
  },
  {
    id: '2026-10-30d',
    date: '2026-10-30',
    title: { fr: '🔐 Higgsfield sur ce PC (appli PC)', en: '🔐 Higgsfield on this PC (desktop app)' },
    items: {
      fr: [
        'Genjutsu › « Sur ce PC » : connecte chaque compte Higgsfield une fois dans la vraie page Higgsfield (email, mot de passe, code 2FA) ; la session reste sur ton PC, ScaleFlow ne voit aucun identifiant.',
        '« Calibrer » : enregistre les appels du site pendant une génération faite à la main (sans jetons) pour brancher la génération en local.',
      ],
      en: [
        'Genjutsu › “On this PC”: sign in each Higgsfield account once on the real Higgsfield page (email, password, 2FA code); the session stays on your PC, ScaleFlow never sees any credentials.',
        '“Calibrate”: records the site’s calls during a generation made by hand (no tokens) to wire local generation.',
      ],
    },
  },
  {
    id: '2026-10-30c',
    date: '2026-10-30',
    title: { fr: '📁 Sous-dossiers dans la Banque · Genjutsu : un dossier par modèle', en: '📁 Subfolders in the Bank · Genjutsu: one folder per model' },
    items: {
      fr: [
        'Banque : des dossiers dans les dossiers. Clic droit sur un dossier → « Nouveau sous-dossier » (ou « Nouveau dossier » → Dans…), flèche pour replier, et ouvrir un dossier montre aussi ses sous-dossiers. Renommer ou supprimer suit les sous-dossiers.',
        'Genjutsu : chaque modèle a son dossier de la Banque (par défaut « Genjutsu › Prénom », modifiable) — ses vidéos, spoofées ou telles quelles, y vont directement.',
        'Genjutsu : vérification de l’accès Blowsome au démarrage, et les comptes Higgsfield s’ajoutent, se choisissent et se reconnectent directement dans l’onglet.',
      ],
      en: [
        'Bank: folders inside folders. Right-click a folder → “New subfolder” (or “New folder” → In…), arrow to collapse, and opening a folder also shows its subfolders. Rename or delete follows the subfolders.',
        'Genjutsu: each model has its own Bank folder (default “Genjutsu › Name”, editable) — her videos, spoofed or as is, go straight into it.',
        'Genjutsu: Blowsome access check at startup, and Higgsfield accounts are added, picked and reconnected right in the tab.',
      ],
    },
  },
  {
    id: '2026-10-30b',
    date: '2026-10-30',
    title: { fr: '✦ Genjutsu, version propre', en: '✦ Genjutsu, clean version' },
    items: {
      fr: [
        'Genjutsu est maintenant une vraie page ScaleFlow en 3 étapes : choisis ta modèle (sa photo de référence), colle les liens des reels, lance — chaque vidéo est refaite avec sa tête.',
        'Nouvelle modèle en 1 clic (1 à 4 photos), partagée avec le générateur ; options simples pour le prompt (plusieurs filles, garder les textes, autre tenue) ; 480p par défaut.',
        'Résultats en direct (8 à la fois par compte), raison claire en cas de refus, bouton Relancer, et spoof auto en X versions rangées dans la Banque (un dossier par modèle).',
      ],
      en: [
        'Genjutsu is now a real 3-step ScaleFlow page: pick your model (her reference photo), paste the reel links, launch — every video is remade with her face.',
        'New model in 1 click (1 to 4 photos), shared with the generator; simple prompt options (several girls, keep texts, different outfit); 480p by default.',
        'Live results (8 at a time per account), clear reason when rejected, Retry button, and auto-spoof into X versions saved in the Bank (one folder per model).',
      ],
    },
  },
  {
    id: '2026-10-30',
    date: '2026-10-30',
    title: { fr: '✦ Genjutsu dans ScaleFlow (accès Blowsome)', en: '✦ Genjutsu inside ScaleFlow (Blowsome access)' },
    items: {
      fr: [
        'Nouvelle page Genjutsu : le générateur (mouvement d’une vidéo transféré sur ta référence, Higgsfield) directement dans l’app — réservée aux comptes avec l’accès Blowsome, sans mot de passe à taper.',
        'Spoof auto : chaque génération réussie est déclinée en X versions uniques (iPhone 15 · France par défaut) et rangée dans la Banque — un dossier fixe ou un dossier par modèle.',
      ],
      en: [
        'New Genjutsu page: the generator (a video’s motion transferred onto your reference, Higgsfield) right inside the app — for accounts with Blowsome access, no password to type.',
        'Auto-spoof: every successful generation becomes X unique versions (iPhone 15 · France by default) saved in the Bank — one fixed folder or one folder per model.',
      ],
    },
  },
  {
    id: '2026-10-29b',
    date: '2026-10-29',
    title: { fr: '🎭 API : Spoof et Remix à distance + appareil enfin écrit dans les vidéos', en: '🎭 API: remote Spoof and Remix + device finally written into videos' },
    items: {
      fr: [
        'API ScaleFlow : /tools/spoof (vidéos et photos) et /tools/remix — mêmes réglages que le Studio, faits par le serveur, résultat rangé dans la banque.',
        'Spoof : l’appareil choisi (iPhone 15 Pro, Galaxy S23…) est maintenant vraiment écrit dans la vidéo (avant, seul le GPS l’était).',
        'API : marquer une vidéo « utilisée », la déplacer, la mettre à la corbeille, ou ne lister que les jamais utilisées.',
        'Réglages › Intégrations › Activité de l’API : chaque appel reçu, réussi ou refusé, avec la raison (clé mal copiée, appel depuis une page web…).',
      ],
      en: [
        'ScaleFlow API: /tools/spoof (videos and photos) and /tools/remix — same settings as the Studio, done by the server, result saved in the bank.',
        'Spoof: the chosen device (iPhone 15 Pro, Galaxy S23…) is now really written into the video (before, only the GPS was).',
        'API: mark a video as “used”, move it, send it to the trash, or list only never-used ones.',
        'Settings › Integrations › API activity: every call received, succeeded or refused, with the reason (badly copied key, call from a web page…).',
      ],
    },
  },
  {
    id: '2026-10-29',
    date: '2026-10-29',
    title: { fr: '🔗 API ScaleFlow : relie ta banque à ton autre site', en: '🔗 ScaleFlow API: link your bank to your other site' },
    items: {
      fr: [
        'Réglages › Intégrations › API ScaleFlow : crée une clé pour que ton autre site (ex. celui du staff) voie ta banque, récupère les vidéos et t’envoie du contenu.',
        'Site partenaire : sa banque apparaît dans la Banque (bouton à son nom), séparée de la tienne ; importe ses vidéos dans le dossier de ton choix.',
        'Sélectionne des médias › « Envoyer vers … » : ils sont copiés directement dans le dossier voulu chez lui, tous en même temps.',
        'Studio vidéo et Auto-contenu : « Envoyer direct vers » — chaque montage terminé part tout seul dans le dossier choisi chez lui.',
      ],
      en: [
        'Settings › Integrations › ScaleFlow API: create a key so your other site (e.g. your staff’s) sees your bank, grabs videos and sends you content.',
        'Partner site: their bank shows in the Bank (button with their name), separate from yours; import their videos into the folder you want.',
        'Select media › “Send to …”: they are copied straight into the folder you choose on their side, all at once.',
        'Video Studio and Auto-content: “Send straight to” — every finished edit goes on its own into the chosen folder on their side.',
      ],
    },
  },
  {
    id: '2026-10-28',
    date: '2026-10-28',
    title: { fr: '📱 iRemoTech : temps réel, Instagram toujours trouvé, Story fiable', en: '📱 iRemoTech: real time, Instagram always found, reliable Story' },
    items: {
      fr: [
        'Les containers de chaque iPhone sont partagés dans l’agence et se mettent à jour en direct (fini les « 0c » sur un autre PC).',
        'La liste et l’état des iPhones (point vert / rouge) s’actualisent tout seuls toutes les 15 s.',
        'Ouverture d’Instagram plus fiable : l’icône est trouvée par son NOM, même sur un fond d’écran clair ou coloré, et une autre appli (ex. Instacart) n’est plus ouverte par erreur.',
        'Story : la vidéo est choisie via la vignette en bas à gauche (la plus récente), et les effets de la caméra ne sont plus touchés par erreur.',
        'Posting : publication via POST (galerie directe → dernière vidéo → Suivant → légende → Partager) au lieu de la caméra Reel ; rien n’est publié si l’écran de légende n’est pas atteint.',
      ],
      en: [
        'Each iPhone’s containers are shared across the agency and update live (no more “0c” on another PC).',
        'The iPhone list and status (green / red dot) refresh on their own every 15 s.',
        'More reliable Instagram opening: the icon is found by its NAME, even on a light or colorful wallpaper, and another app (e.g. Instacart) is no longer opened by mistake.',
        'Story: the video is picked through the bottom-left thumbnail (the most recent one), and camera effects are no longer touched by mistake.',
        'Posting: published through POST (gallery → latest video → Next → caption → Share) instead of the Reel camera; nothing is posted if the caption screen isn’t reached.',
      ],
    },
  },
  {
    id: '2026-10-14d',
    date: '2026-10-14',
    title: { fr: '🎨 Travail sur l’interface de ScaleFlow', en: '🎨 Work on the ScaleFlow interface' },
    items: {
      fr: ['Travail sur l’interface de ScaleFlow : Explorer, Tableau de bord, Studio vidéo et tous les onglets.'],
      en: ['Work on the ScaleFlow interface: Explore, Dashboard, Video Studio and every tab.'],
    },
  },
  {
    id: '2026-10-14',
    date: '2026-10-14',
    title: { fr: '📸 Veille Reels : les profils comme sur Instagram', en: '📸 Reels Watch: profiles just like Instagram' },
    items: {
      fr: [
        'Clique sur un @ (carte, fiche, ronds des comptes) : tu arrives sur son profil comme sur Instagram — photo, bio, abonnés, posts « à la une », grille Reels / Publications.',
        'Sur chaque profil, l’analyse ScaleFlow : vues habituelles, meilleur Reel, Reels viraux, engagement et rythme de publication.',
        'Nouvelle fiche d’un Reel : vidéo en grand, légende, analyse, et « Plus de @compte » pour enchaîner ses autres vidéos.',
      ],
      en: [
        'Click an @ (card, detail, account circles) to land on their profile just like Instagram — photo, bio, followers, highlights, Reels / Posts grid.',
        'On every profile, the ScaleFlow analysis: usual views, best Reel, viral Reels, engagement and posting pace.',
        'New Reel detail: big video, caption, analysis, and “More from @account” to binge their other videos.',
      ],
    },
  },
  {
    id: '2026-10-13',
    date: '2026-10-13',
    title: { fr: '✨ Refonte de l’application', en: '✨ App redesign' },
    items: { fr: ['Refonte de l’application.'], en: ['App redesign.'] },
  },
  {
    id: '2026-10-11c',
    date: '2026-10-11',
    title: { fr: '🔥 Nouveau : la Veille Reels', en: '🔥 New: Reels Watch' },
    items: {
      fr: [
        'Les Reels qui explosent en ce moment, classés par vues, avec le badge « ×N la normale » quand un Reel fait bien plus que d’habitude.',
        'Filtres FR / US, période, niche et compte. Sur chaque Reel : vues, likes, commentaires, légende, téléchargement de la vidéo et lien.',
        '« Mes comptes » : suis tes propres comptes pour voir quelles vidéos marchent le mieux. Menu Analyse → Veille Reels.',
      ],
      en: [
        'Reels blowing up right now, ranked by views, with a “×N normal” badge when a Reel does far better than usual.',
        'FR / US, period, niche and account filters. On each Reel: views, likes, comments, caption, video download and link.',
        '“My accounts”: track your own accounts to see which videos perform best. Menu Analytics → Reels Watch.',
      ],
    },
  },
  {
    id: '2026-10-11b',
    date: '2026-10-11',
    title: { fr: '🔗 Les Liens ScaleFlow sont arrivés', en: '🔗 ScaleFlow Links are here' },
    items: {
      fr: [
        'Ta page de liens façon Linktree : photo, badge vérifié, fonds et effets animés, boutons et cartes image, animations.',
        'Un lien suivi par compte, créé automatiquement pour tous tes comptes (avec leurs liens OF / MYM).',
        'Tableau de bord : visites, clics, taux de clic, en direct, pays, meilleurs comptes. Menu Analyse → Liens.',
      ],
      en: [
        'Your Linktree-style link page: photo, verified badge, animated backgrounds and effects, buttons and image cards, animations.',
        'One tracked link per account, created automatically for all your accounts (with their OF / MYM links).',
        'Dashboard: visits, clicks, click-through rate, live, countries, top accounts. Menu Analytics → Links.',
      ],
    },
  },
  {
    id: '2026-10-11',
    date: '2026-10-11',
    title: { fr: 'Relancer les échecs + calendrier', en: 'Retry failures + calendar' },
    items: {
      fr: [
        'Activité : « Relancer » rouvre la publication avec seulement les comptes échoués et les mêmes vidéos, déjà sélectionnés.',
        'Programmé : nouvelle vue Calendrier (semaine / mois). Glisse un post en attente sur un autre jour pour le décaler.',
        'Publier un Reel : bouton « Miniature » bien visible sur chaque vidéo, et choix des miniatures possible à l’étape Lancement.',
      ],
      en: [
        'Activity: “Retry” reopens posting with only the failed accounts and the same videos, already selected.',
        'Scheduled: new Calendar view (week / month). Drag a pending post onto another day to move it.',
        'Post a Reel: clear “Thumbnail” button on each video, and thumbnails can be picked at the Launch step.',
      ],
    },
  },
  {
    id: '2026-10-10c',
    date: '2026-10-10',
    title: { fr: 'Publication TikTok', en: 'TikTok posting' },
    items: {
      fr: ['Publication : nouveau format « Vidéo TikTok » (même parcours que les Reels), et formats rangés par réseau — Instagram, TikTok, autres réseaux — pour ne plus se tromper.'],
      en: ['Posting: new “TikTok video” format (same flow as Reels), and formats grouped by network — Instagram, TikTok, other networks — so you never mix them up.'],
    },
  },
  {
    id: '2026-10-10b',
    date: '2026-10-10',
    title: { fr: 'Aperçu du Reel', en: 'Reel preview' },
    items: {
      fr: ['Publier un Reel : l’aperçu montre le Reel comme sur Instagram (vidéo, compte et légende tirés au hasard, bouton « Autre aperçu »).'],
      en: ['Post a Reel: the preview shows the Reel like on Instagram (random video, account and caption, “Another preview” button).'],
    },
  },
  {
    id: '2026-10-10',
    date: '2026-10-10',
    title: { fr: 'Mise à jour Flow Builder', en: 'Flow Builder update' },
    items: {
      fr: [
        'Mise à jour du Flow Builder.',
        'Interface plus nette partout : champs, interrupteurs et onglets harmonisés, chargements plus fluides, meilleur affichage sur mobile.',
      ],
      en: [
        'Flow Builder update.',
        'Cleaner interface everywhere: consistent fields, switches and tabs, smoother loading, better on mobile.',
      ],
    },
  },
  {
    id: '2026-10-09g',
    date: '2026-10-09',
    title: { fr: 'Téléphones éteints automatiquement + historique fiable', en: 'Phones turned off automatically + reliable history' },
    items: {
      fr: [
        'Garde-fou : un téléphone allumé sans tâche en cours est éteint au bout de 10 min, même si l’app est fermée (warmup respecté).',
        'Téléphones : bouton d’alimentation au début de chaque ligne pour éteindre un téléphone, et « Tout éteindre ».',
        'Activité : chaque post apparaît dès son lancement (« En cours », puis « Interrompu » si l’app a été fermée) et le vrai résultat est retrouvé chez GeeLark.',
        'Activité : « Récupérer les dernières 24 h » reconstitue les runs qui n’avaient pas été enregistrés.',
      ],
      en: [
        'Safeguard: a phone left on with no running task is turned off after 10 min, even when the app is closed (Warmup is respected).',
        'Phones: power button at the start of each row to turn a phone off, plus “Turn all off”.',
        'Activity: every post shows up as soon as it starts (“In progress”, then “Interrupted” if the app was closed) and its real result is fetched from GeeLark.',
        'Activity: “Recover the last 24 h” rebuilds runs that were never saved.',
      ],
    },
  },
  {
    id: '2026-10-09f',
    date: '2026-10-09',
    title: { fr: 'Banque : sélection rapide', en: 'Library: quick selection' },
    items: {
      fr: [
        'Reste appuyé sur une vidéo pour la sélectionner, puis glisse sur les autres pour en cocher plein d’un coup.',
        'Dès qu’une vidéo est cochée, un simple clic coche les suivantes ; rectangle de sélection sur un espace vide.',
        'Raccourcis : Ctrl+A tout sélectionner, Suppr pour supprimer, Échap pour annuler.',
        'Nouveautés : « Voir toutes les mises à jour » affiche tout l’historique, mois par mois.',
      ],
      en: [
        'Press and hold a video to select it, then drag across the others to select many at once.',
        'Once one is selected, a simple click selects more; drag a box on empty space to select a group.',
        'Shortcuts: Ctrl+A select all, Delete to remove, Esc to cancel.',
        'What’s new: “See all updates” shows the full history, month by month.',
      ],
    },
  },
  {
    id: '2026-10-09e',
    date: '2026-10-09',
    title: { fr: 'Plus simple à prendre en main', en: 'Easier to get started' },
    items: {
      fr: [
        'Nouveau guide « Bien démarrer » sur l’accueil : 4 étapes cochées automatiquement (GeeLark, téléphones, contenu, 1er Reel).',
        'Publier un Reel : barre en bas avec le récap (comptes, vidéos, crédits) et ce qu’il manque pour continuer.',
        'Chargements plus fluides, confirmations et messages intégrés à l’app (plus de fenêtres du navigateur).',
      ],
      en: [
        'New “Get started” guide on Home: 4 steps checked off automatically (GeeLark, phones, content, first Reel).',
        'Post a Reel: bottom bar with the summary (accounts, videos, credits) and what’s missing to continue.',
        'Smoother loading, built-in confirmations and messages (no more browser pop-ups).',
      ],
    },
  },
  {
    id: '2026-10-09d',
    date: '2026-10-09',
    title: { fr: 'Nouvelle interface', en: 'New interface' },
    items: {
      fr: [
        'Design entièrement revu : plus sobre, plus net et plus lisible sur toutes les pages.',
        'Nouvelle police (Inter) intégrée à l’app, boutons, champs et tableaux harmonisés.',
        'Meilleur affichage sur petit écran : barre latérale repliée et barre du haut simplifiée.',
      ],
      en: [
        'Fully redesigned: cleaner, sharper and easier to read on every page.',
        'New built-in font (Inter), consistent buttons, fields and tables.',
        'Better on small screens: collapsed sidebar and a simpler top bar.',
      ],
    },
  },
  {
    id: '2026-10-09c',
    date: '2026-10-09',
    title: { fr: 'Correctif : fin des stories', en: 'Fix: finishing Stories' },
    items: {
      fr: [
        'La story se publie maintenant même quand Instagram affiche une flèche « Suivant » puis « Partager » au lieu de « Your story ».',
        'Fonctionne aussi quand Instagram est en français sur le téléphone (« Votre story », « Ta story »).',
        'Aucun risque de double publication : l’app n’agit que si la story n’est pas encore partie.',
      ],
      en: [
        'Stories now get published even when Instagram shows a “Next” arrow then “Share” instead of “Your story”.',
        'Also works when Instagram is in French on the phone (“Votre story”, “Ta story”).',
        'No risk of posting twice: the app only acts if the Story hasn’t gone out yet.',
      ],
    },
  },
  {
    id: '2026-10-09b',
    date: '2026-10-09',
    title: { fr: 'Correctif : proxy rotatif', en: 'Fix: rotating proxy' },
    items: {
      fr: [
        'Les proxys rotatifs restent bien enregistrés après un rechargement (ils semblaient s’effacer sur les comptes perso).',
        'La rotation d’IP est de nouveau appliquée avant chaque téléphone (posting, story, warmup).',
        'Message clair si tu n’as pas le droit de modifier les proxys de ton organisation.',
      ],
      en: [
        'Rotating proxies now stay saved after a reload (they seemed to disappear on personal accounts).',
        'IP rotation is applied again before each phone (posting, Story, Warmup).',
        'Clear message if you’re not allowed to change your organization’s proxies.',
      ],
    },
  },
  {
    id: '2026-10-09',
    date: '2026-10-09',
    title: { fr: 'ScaleFlow en anglais + nouveautés', en: 'ScaleFlow in English + release notes' },
    items: {
      fr: [
        "L'application est disponible en anglais : bouton FR / EN en haut à droite (et dans Réglages).",
        'Après chaque mise à jour, un récap des nouveautés s’affiche en haut de l’écran.',
        'Clique sur la pastille « MAJ » pour revoir les changements des 3 dernières mises à jour.',
      ],
      en: [
        'The app is now available in English: FR / EN switch at the top right (and in Settings).',
        'After each update, a summary of what’s new shows up at the top of the screen.',
        'Click the “Updated” pill to see the changes from the last 3 updates.',
      ],
    },
  },
  {
    id: '2026-10-07',
    date: '2026-10-07',
    title: { fr: 'Stats Instagram plus fiables', en: 'More reliable Instagram stats' },
    items: {
      fr: [
        'Nouveau fournisseur de stats (HikerAPI) avec bascule automatique sur l’ancien en cas de panne.',
        'Les stats ne s’arrêtent plus sans prévenir quand un fournisseur ne répond pas.',
        'Moins de requêtes par compte : synchronisation plus rapide.',
      ],
      en: [
        'New stats provider (HikerAPI) with automatic fallback to the previous one if it goes down.',
        'Stats no longer stop silently when a provider doesn’t respond.',
        'Fewer requests per account: faster syncing.',
      ],
    },
  },
  {
    id: '2026-10-06',
    date: '2026-10-06',
    title: { fr: 'Édition de profil en masse', en: 'Bulk profile editing' },
    items: {
      fr: [
        'Nom affiché et nom d’utilisateur (@) sont maintenant deux champs séparés.',
        'Photo de profil en masse depuis ta banque (une photo différente par compte possible).',
        'Correctif : changer le @ ne modifie plus le nom affiché par erreur.',
        'Flow Builder et édition en masse : disponibles pour tous le 11/10.',
      ],
      en: [
        'Display name and username (@) are now two separate fields.',
        'Bulk profile pictures from your Library (a different photo per account if you want).',
        'Fix: changing the @ no longer changes the display name by mistake.',
        'Flow Builder and bulk editing: available to everyone on Oct 11.',
      ],
    },
  },
  {
    id: '2026-10-05',
    date: '2026-10-05',
    title: { fr: 'Toujours à jour', en: 'Always up to date' },
    items: {
      fr: [
        'La date de la dernière mise à jour est affichée en haut.',
        'Un bandeau te prévient quand une nouvelle version est en ligne, avec un bouton « Rafraîchir ».',
        'Si une page ne s’ouvre plus après une mise à jour, l’app se recharge toute seule.',
      ],
      en: [
        'The date of the latest update is shown at the top.',
        'A banner tells you when a new version is live, with a “Refresh” button.',
        'If a page fails to open after an update, the app reloads by itself.',
      ],
    },
  },
  {
    id: '2026-10-03',
    date: '2026-10-03',
    title: { fr: 'Fiabilité et vitesse', en: 'Reliability and speed' },
    items: {
      fr: [
        'Les téléphones s’éteignent automatiquement après un échec ou à la fin d’une tâche, et au bout de 10 min s’ils restent allumés (sauf warmup).',
        'Remboursements de crédits fiabilisés (annulations, échecs).',
        'Chargement de l’app près de 3× plus léger.',
      ],
      en: [
        'Phones now turn off automatically after a failure or when a task ends, and after 10 min if left on (except Warmup).',
        'More reliable credit refunds (cancellations, failures).',
        'The app loads with a bundle almost 3× lighter.',
      ],
    },
  },
]

export const LATEST = CHANGELOG[0]

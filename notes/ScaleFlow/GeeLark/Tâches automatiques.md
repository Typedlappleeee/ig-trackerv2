---
tags: [geelark, recurring_tasks_credits_charged_date, date]
source: CLAUDE.md
---

# Tâches automatiques

- **50 crédits/jour** par tâche active, débités chaque nuit à **minuit UTC**.
- **Premier jour** : les 50 crédits journaliers sont débités au moment du **premier posting** (pas à minuit), car la tâche vient juste d'être activée.
- **Chaque exécution** : `nb_téléphones × 2` crédits supplémentaires (même logique que Mass Posting).
- Si les crédits sont insuffisants (débit journalier OU débit par exécution), la tâche est **mise en pause automatiquement**.
- La colonne `recurring_tasks.credits_charged_date` (type `date`) enregistre la dernière date UTC de débit journalier pour éviter le double débit.

## Liens

- Rubrique : [[GeeLark]]

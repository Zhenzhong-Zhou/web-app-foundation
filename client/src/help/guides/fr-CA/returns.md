# Retours

Une autorisation de retour indique ce qu’un client peut renvoyer d’une vente, et si c’est crédité, remplacé ou ni l’un ni l’autre. Vous la créez à partir de la vente concernée.

## Autoriser un retour {#authorize}

1. Ouvrez la vente dans [Commandes](/orders) et appuyez sur **Autoriser un retour**.
2. Indiquez la **Raison du retour**, dans les mots du client.
3. Pour chaque article, saisissez combien peut revenir et, sous **Ensuite**, choisissez **Crédit**, **Remplacement** ou **Ni crédit ni remplacement**.
4. Laissez **Le client renvoie la marchandise** coché si une boîte arrivera, et choisissez où elle revient. Décochez-le si le client a été invité à garder ou à détruire la marchandise : le crédit suit alors ce que vous autorisez.
5. Appuyez sur **Autoriser**. Son PDF peut être envoyé au client.

> Seule une personne qui peut autoriser des retours voit **Autoriser un retour**, et seule une personne qui peut les modifier voit **Clore l’autorisation**, **Annuler l’autorisation**, **Lier un retour** et **Créer le remplacement**.

## Recevoir la marchandise {#receive}

Une autorisation vient avant que la marchandise bouge, et le stock ne change pas; un retour, c’est la boîte à la porte, et le stock change alors. Chaque fenêtre dit son moment dans sa première ligne.

1. Quand la boîte arrive, ouvrez la vente et appuyez sur **Recevoir un retour**, dans son onglet Articles ou Retours. Ou appuyez sur **Recevoir un retour…** sur la page de l’autorisation : la fenêtre de la vente s’ouvre avec cette autorisation choisie.
2. Sous **Autorisation de retour**, la seule autorisation en cours de la vente est choisie d’elle-même. S’il y en a plusieurs, choisissez-en une, ou **Aucune autorisation**, avant d’enregistrer. Avec **Aucune autorisation** alors qu’une est en cours, une ligne ambre indique que le retour ne donne droit à aucun crédit tant qu’il n’y est pas lié; il est tout de même reçu.
3. Choisissez l’emplacement sous **Placer dans** : habituellement un casier marqué non disponible, pour que la marchandise ne puisse pas être expédiée de nouveau avant vérification. Chaque lot est un lien vers sa page.
4. Appuyez sur **Recevoir le retour**. La marchandise n’est pas encore remise dans le stock disponible : une fois vérifiée, déplacez-la sur une tablette ou corrigez le compte si elle doit être radiée. Après la boîte qui ramène le reste de la marchandise d’une autorisation, le message le dit, avec **Ouvrir** et le numéro de l’autorisation : son crédit ou son remplacement attend là.

Une ligne expédiée avant que son article suive les lots indique **Expédié avant le suivi par lot**, et où elle va : **Va dans le lot** créé au début du suivi, ou **Va dans un lot créé pour nous à son retour** quand l’article n’avait alors rien en stock. Elle revient au coût auquel elle est partie, et une expédition annulée de la même façon remet sa marchandise dans le même lot.

La marchandise arrivée avant la création de l’autorisation est comptée sur celle-ci avec **Lier un retour**, une seule fois.

> Seule une personne qui peut recevoir des marchandises voit **Recevoir un retour**. Le modèle de rôle Entrepôt voit aussi les autorisations de retour, pour que la personne qui reçoit un retour puisse en choisir une; un rôle déjà créé garde ce qu’il avait, et un propriétaire le modifie dans Rôles.

## Sur la vente {#on-the-sale}

L’onglet **Retours** de la vente contient les deux, et son nombre compte les deux :

- **Autorisés** : chaque autorisation avec son statut, et combien est attendu, revenu et encore à venir, un lien vers sa page.
- **Revenus** : chaque retour, le plus récent d’abord, avec l’autorisation sur laquelle il est compté.

Sans l’un ni l’autre, l’onglet le dit, et offre **Autoriser un retour** et **Recevoir un retour** à qui le peut.

## Créditer ou remplacer {#resolve}

- Pour un crédit, appuyez sur **Créditer sur** suivi du numéro de la facture, sur l’autorisation, puis émettez la note de crédit.
- Pour un remplacement, appuyez sur **Créer le remplacement** : une vente brouillon s’ouvre avec les articles à remplacer, à zéro. Confirmez-la et expédiez-la comme toute vente.

> Seule une personne qui peut émettre des factures voit **Créditer sur**.

Quand plus rien ne se fera, appuyez sur **Clore l’autorisation**. **Annuler l’autorisation** n’est offert que tant que rien n’est revenu ni n’a été crédité.

## Les mots que vous verrez {#words}

- **En cours** : d’autres articles peuvent encore revenir ou être crédités.
- **Close** : terminée. Ce qui a été reçu et crédité reste tel quel.
- **Annulée** : rien ne s’est passé.

## Si quelque chose est refusé {#refused}

- On ne peut pas autoriser plus que ce que le client détient, soit l’expédié moins le retourné.
- Un échantillon n’a jamais été facturé; il ne peut donc pas être crédité. Remplacez-le, ou reprenez-le sans crédit ni remplacement.
- Un remplacement ne peut pas être créé pour un client retiré. Remettez-le d’abord en usage dans [Partenaires](/partners).
- Une autorisation qui a déjà un crédit est close plutôt qu’annulée.

Voir aussi [Factures](/invoices).

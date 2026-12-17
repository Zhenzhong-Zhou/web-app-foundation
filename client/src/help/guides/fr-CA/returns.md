# Retours

Retours compte deux onglets. **Des clients** sert aux marchandises qu’un client renvoie : une autorisation de retour indique ce qu’il peut renvoyer d’une vente, et si c’est crédité, remplacé ou ni l’un ni l’autre. Vous la créez à partir de la vente concernée. **Aux fournisseurs** sert aux marchandises que vous renvoyez à un fournisseur, à partir de l’achat sur lequel elles sont arrivées.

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
3. Choisissez l’emplacement sous **Placer dans** : habituellement un casier marqué non disponible, pour que la marchandise ne puisse pas être expédiée de nouveau avant vérification. Chaque lot est un lien vers sa page. Pour une vente qu’un magasin a déclarée sur un bon de consignation encore ouvert, le magasin vient en dernier, « Chez Kerrisdale Natural Health (bon de consignation CSG-000001) » : les marchandises lui reviennent sur le bon.
4. Appuyez sur **Recevoir le retour**. La marchandise n’est pas encore remise dans le stock disponible : une fois vérifiée, déplacez-la sur une tablette ou corrigez le compte si elle doit être radiée. Après la boîte qui ramène le reste de la marchandise d’une autorisation, le message le dit, avec **Ouvrir** et le numéro de l’autorisation : son crédit ou son remplacement attend là.

Une ligne expédiée avant que son article suive les lots indique **Expédié avant le suivi par lot**, et où elle va : **Va dans le lot** créé au début du suivi, ou **Va dans un lot créé pour nous à son retour** quand l’article n’avait alors rien en stock. Elle revient au coût auquel elle est partie, et une expédition annulée de la même façon remet sa marchandise dans le même lot.

La marchandise arrivée avant la création de l’autorisation est comptée sur celle-ci avec **Lier un retour**, une seule fois.

> Seule une personne qui peut recevoir des marchandises voit **Recevoir un retour**. Le modèle de rôle Entrepôt voit aussi les autorisations de retour, pour que la personne qui reçoit un retour puisse en choisir une; un rôle déjà créé garde ce qu’il avait, et un propriétaire le modifie dans Rôles.

## Sur la vente {#on-the-sale}

L’onglet **Retours** de la vente contient les deux, et son nombre compte les deux :

- **Autorisés** : chaque autorisation avec son statut, et combien est attendu, revenu et encore à venir, un lien vers sa page.
- **Revenus** : chaque retour, le plus récent d’abord, avec l’autorisation sur laquelle il est compté.

Sans l’un ni l’autre, l’onglet le dit, et offre **Autoriser un retour** et **Recevoir un retour** à qui le peut.

Dans son onglet **Articles**, **Retourné** s’affiche à côté d’**Expédiée** sur chaque ligne, **Expédiée** ne baissant jamais, et **Gardé après retours** dit ce que le client a gardé : l’expédié moins le retourné.

## Créditer ou remplacer {#resolve}

- Pour un crédit, appuyez sur **Créditer sur** suivi du numéro de la facture, sur l’autorisation, puis émettez la note de crédit.
- Pour un remplacement, appuyez sur **Créer le remplacement** : une vente brouillon s’ouvre avec les articles à remplacer, à zéro. Confirmez-la et expédiez-la comme toute vente.

> Seule une personne qui peut émettre des factures voit **Créditer sur**.

Quand plus rien ne se fera, appuyez sur **Clore l’autorisation**. **Annuler l’autorisation** n’est offert que tant que rien n’est revenu ni n’a été crédité.

## Retourner des marchandises à un fournisseur {#supplier}

Un retour au fournisseur indique quelles marchandises retournent à un fournisseur, et pourquoi. Il a son propre numéro, SR-000001 par défaut, et il est créé avant que rien ne bouge : le stock change quand il est renvoyé, plus bas. Des marchandises arrivées endommagées, mauvaises, en trop, périmées ou rappelées retournent ainsi plutôt que par **Sortie de stock…**, pour que le fournisseur, l’achat et le crédit les suivent.

1. Ouvrez l’achat confirmé ou clos dans [Commandes](/orders), appuyez sur **Plus**, puis sur **Retourner au fournisseur…**. Un achat clos en accepte aussi, car la plupart des défauts se découvrent une fois la commande terminée.
2. Pour chaque article, saisissez combien retourne. Une ligne peut retourner ce que l’achat a reçu, moins ce que d’autres retours détiennent déjà; pour un article suivi par lot, la fenêtre liste les lots que cet achat a reçus, avec ce qui est arrivé sur lui et ce qui est en stock.
3. Choisissez le **Motif** de chaque ligne : **Endommagé**, **Mauvais article**, **Livré en trop**, **Périmé ou défaut de qualité**, **Rappelé par le fournisseur** ou **Autre**, qui demande une note. Choisissez la **Réponse souhaitée** : **Crédit**, **Remplacement** ou **Rien**. Aucun n’est choisi pour vous : le motif s’imprime sur le document du fournisseur, et la réponse décide si l’achat attend un remplacement.
4. Saisissez le **Numéro de retour du fournisseur** s’il vous en a donné un, car beaucoup de fournisseurs refusent les marchandises qui arrivent sans lui. Il peut être ajouté plus tard.
5. Appuyez sur **Ouvrir le retour**. Le retour est **À renvoyer**, et rien n’a quitté le stock. Pour qui peut voir les prix, **Crédit attendu, avant taxes** indique ce que chaque devise devrait rapporter, calculé par le serveur à partir du prix auquel chaque ligne a été achetée, jamais du coût auquel elle sort du stock.

La même fenêtre s’ouvre avec **Retourner au fournisseur…** sur la page d’un lot et dans les Actions d’une ligne d’[Inventaire](/inventory) : un lot reçu sur un seul achat ouvre la fenêtre de cet achat avec le lot choisi, et tout autre stock ouvre la fenêtre sans achat. **Nouveau retour au fournisseur**, sous Aux fournisseurs, demande de quel achat il s’agit, ou **Aucun bon de commande**. Un retour sans achat sert au stock arrivé sans commande ici : il nomme le fournisseur, en proposant d’abord celui dont le stock a été reçu, puis les fournisseurs, les autres derrière **Autres partenaires**, accepte un prix que vous saisissez pour le crédit attendu, ou aucun, et se limite à ce qui est en stock.

Tant qu’un retour est ouvert, **Modifier** change ses lignes et le numéro de retour du fournisseur, et **Annuler le retour**, qui demande d’abord confirmation, rend ses quantités à l’achat. Un retour renvoyé ne se modifie ni ne s’annule, mais **Ajouter** ou **Modifier** à côté de son numéro de retour du fournisseur le donne ou le corrige, puisqu’il arrive souvent après le départ des marchandises.

> Seule une personne qui peut voir les commandes voit **Aux fournisseurs**, et seule une personne qui peut modifier les commandes voit **Retourner au fournisseur…**, **Modifier**, **Annuler le retour** et **Consigner la réponse du fournisseur…**. Les montants demandent **Voir les prix des commandes**. Pour en faire plus, demandez à une personne qui peut modifier les rôles.

## Renvoyer les marchandises {#ship-back}

1. Ouvrez le retour ouvert et appuyez sur **Renvoyer…**. Cette action sort les marchandises du stock : appuyez dessus quand elles partent.
2. La fenêtre propose les tablettes d’où chaque lot part : d’abord les emplacements marqués non disponibles, où attendent les marchandises mises de côté, puis les mieux garnis. Appuyez sur **Choisir les tablettes** pour en nommer d’autres, comme à l’expédition d’une vente.
3. Ajoutez, si vous les avez, le **Transporteur**, le **Numéro de suivi** et **Pris en charge par**, le nom inscrit sur le document signé. Les trois sont facultatifs et peuvent être ajoutés plus tard. Une fois renvoyé, **Imprimer** sur la page du retour donne le PDF Retour au fournisseur qui voyage avec les marchandises, avec ce que vous avez saisi.
4. Appuyez sur **Renvoyer**.

Le stock baisse par lot et par tablette, **Retourné** monte sur la ligne de l’achat à côté de **Reçue**, qui ne baisse jamais, et le retour indique **En attente du fournisseur**, avec les jours d’attente. Un retour dont chaque ligne dit Rien est clos ici, puisque le fournisseur n’a rien à répondre. Mouvements indique la sortie de chaque lot par **Retourné au fournisseur**, et [Tracer un lot](/lots#trace) la liste à part des clients qu’un rappel doit joindre.

Tout lot et tout emplacement peuvent partir, y compris un lot périmé et du stock à un emplacement marqué non disponible : c’est leur sortie. Seul le stock réservé pour une vente confirmée ou remis à un ordre est refusé, et la ligne nomme le lot, l’écart et quoi faire. Un retour part une seule fois et en entier : quand il y a moins en stock que ce qu’il envoie, la fenêtre le dit et offre **Modifier le retour**; modifiez-le selon ce qui part, puis renvoyez-le. Un numéro de retour du fournisseur manquant est une ligne ambre, jamais un refus, avec **L’ajouter**; là où votre organisation a activé **Renvoyer exige le numéro de retour du fournisseur**, sur [Organisation](/settings/organization) sous Stock, la ligne est rouge et **Renvoyer** reste inutilisable jusqu’à ce que le numéro soit ajouté.

Un retour ouvert ne retient aucun stock. Tant qu’une partie de ses marchandises est à un emplacement marqué disponible, sa page dit en ambre combien peuvent encore être prélevées pour une vente, et où, avec **Déplacer…**, qui ouvre le Déplacement d’Inventaire pour ce lot, la quantité déjà saisie. Ce nombre compte seulement ce que ce retour pourrait encore perdre au profit d’une vente, et la ligne disparaît quand ces marchandises sont mises de côté, à un emplacement marqué non disponible.

Appuyez sur **Imprimer** pour ouvrir le document dans un nouvel onglet, dans les langues de document du fournisseur : les deux numéros, l’achat et la référence du fournisseur, De et À, chaque article avec son lot, le lot du fournisseur, la péremption, la quantité, le motif et la réponse souhaitée, le transporteur et le numéro de suivi une fois renvoyé, et un bloc de signature pour qui prend les marchandises, avec le nom saisi dans Pris en charge par. Sans numéro de retour du fournisseur, il indique qu’aucun n’a été donné. Il n’a aucun prix : qui peut voir le retour peut l’imprimer, aussi tant qu’il est ouvert, sans le transporteur. Après l’annulation du renvoi, il s’imprime de nouveau comme un retour ouvert.

Renvoyé par erreur? Sur un retour en attente, appuyez sur **Plus**, puis sur **Annuler le renvoi**, et dites pourquoi. Chaque lot retourne sur la tablette qu’il a quittée, à la valeur avec laquelle il est parti, un coût tardif compris; **Retourné** baisse et le retour est de nouveau ouvert, son renvoi restant sur sa page, barré, avec qui l’a annulé, quand et pourquoi. Il ne peut plus être annulé une fois la réponse du fournisseur consignée : **Retirer la réponse** d’abord. Ni une fois un remplacement de ses marchandises reçu sur l’achat : elles sont bien reparties. Un transporteur, un numéro de suivi ou un nom saisi de travers se corrige avec **Modifier les détails de l’expédition**, à côté de **Renvoyé**.

> Seule une personne qui peut expédier voit **Renvoyer…**, **Annuler le renvoi** et **Modifier les détails de l’expédition**. Pour en faire plus, demandez à une personne qui peut modifier les rôles.

## Consigner la réponse du fournisseur {#answer}

Une fois les marchandises renvoyées, le retour attend le fournisseur. Quand il répond :

1. Ouvrez le retour et appuyez sur **Consigner la réponse du fournisseur…**.
2. Pour chaque ligne, choisissez ce que le fournisseur a dit : **Crédit**, **Remplacement** ou **Rien**. Chacune commence comme elle a été demandée.
3. Pour les lignes qui disent **Crédit**, indiquez **Comment le crédit est venu** : **Note de crédit**, **Remboursement** ou **Déduit de leur facture**, avec leur référence, sa date et son montant avant taxes, une fois pour chaque devise. Quand le montant diffère de **Attendu**, dites **Pourquoi le montant diffère** : des frais de restockage, le transport.
4. Appuyez sur **Enregistrer la réponse**. Le retour est **Clos**, et sa page indique chaque crédit, avec de combien il est inférieur ou supérieur.

Une réponse consignée par erreur se retire avec **Retirer la réponse**, sous **Plus**, qui demande d’abord confirmation; le retour attend alors de nouveau le fournisseur.

L’application ne tient ni factures de fournisseur ni paiements : la réponse est un registre de ce qu’il a accepté. Le **Crédit attendu** est calculé à partir du prix de chaque ligne, avant taxes et une devise à la fois. La **Valeur sortie du stock, au coût** est le coût auquel les marchandises ont quitté le stock, et **Crédit attendu moins le coût, non dû** est le premier moins la seconde, affiché seulement quand les deux sont dans la devise de votre organisation : c’est l’écart entre un prix et un coût, jamais de l’argent dû. Qui ne peut pas voir les prix des commandes ne voit aucun montant, et qui ne peut pas voir les coûts ne voit aucun des deux montants au coût.

Une ligne dont la réponse souhaitée est **Remplacement** revient sur son achat : dès son renvoi, la ligne de l’achat attend ce qui est reparti, l’indique en **Remplacement à venir**, et **Recevoir** le prend comme toute livraison, un achat clos étant rouvert. Si le fournisseur répond plutôt **Crédit** ou **Rien**, l’achat attend toujours la marchandise : la fenêtre de la réponse et la page du retour le disent en ambre, avec combien et un lien vers l’achat, jusqu’à ce que vous choisissiez **Clore incomplète** sur sa ligne ou que le remplacement arrive. Une ligne qui demandait **Crédit** ou **Rien** et reçoit la réponse **Remplacement** n’ajoute rien à son achat, et la page du retour le dit sous la ligne : recevez ce remplacement avec **Recevoir du stock** dans [Inventaire](/inventory), en choisissant **Hors commande** et en nommant le fournisseur sous **Reçu de**. Un retour sans achat n’a pas de ligne : recevez son remplacement avec **Recevoir du stock** dans [Inventaire](/inventory), en nommant le fournisseur sous **Reçu de**.

## Les mots que vous verrez {#words}

- **En cours** : d’autres articles peuvent encore revenir ou être crédités.
- **Close** : terminée. Ce qui a été reçu et crédité reste tel quel.
- **Annulée** : rien ne s’est passé.

## Si quelque chose est refusé {#refused}

- On ne peut pas autoriser plus que ce que le client détient, soit l’expédié moins le retourné.
- Un échantillon n’a jamais été facturé; il ne peut donc pas être crédité. Remplacez-le, ou reprenez-le sans crédit ni remplacement.
- Un remplacement ne peut pas être créé pour un client retiré. Remettez-le d’abord en usage dans [Partenaires](/partners).
- Une autorisation qui a déjà un crédit est close plutôt qu’annulée.
- Un retour au fournisseur n’accepte pas plus d’une ligne que ce que l’achat a reçu, moins ce que d’autres retours détiennent déjà. Le refus dit combien peut encore retourner, et un retour annulé rend ses quantités.
- Un lot que l’achat n’a pas reçu ne peut pas retourner sur lui. Choisissez un lot qu’il a reçu, ou créez le retour avec **Aucun bon de commande**.
- Une vente, un brouillon et un achat annulé n’acceptent aucun retour au fournisseur, et le refus dit de quoi il s’agit.
- Recevoir ne prend pas plus sur la ligne d’un achat que ce qui a été commandé et renvoyé pour être remplacé, et le refus dit combien peut encore arriver.
- Renvoyer ne déplace rien quand du stock est réservé pour une vente confirmée ou remis à un ordre, ou quand une tablette contient moins que ce que la fenêtre demande. La ligne nomme le lot et l’écart : modifiez le retour, ou choisissez d’autres tablettes.
- Renvoyer est refusé sur un retour qui n’est pas ouvert, et Annuler le renvoi une fois la réponse du fournisseur consignée : **Retirer la réponse** d’abord. Un retour ne se modifie ni ne s’annule que tant qu’il est ouvert.
- Là où votre organisation ne renvoie rien sans le numéro de retour du fournisseur, Renvoyer est refusé sur un retour qui n’en a pas, et rien ne bouge : appuyez sur **L’ajouter** dans la ligne rouge, ou demandez-le à qui peut modifier le retour.

Voir aussi [Factures](/invoices), [Commandes](/orders) et [Mouvements](/movements).

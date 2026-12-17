# Commandes

Une commande, c’est ce que vous achetez à un fournisseur ou vendez à un client. Un achat fait entrer du stock; une vente le fait sortir.

> Une commande n’affiche ni prix, ni totaux, ni PDF à une personne dont les rôles n’incluent pas **Voir les prix des commandes** : pour les voir, demandez à quelqu’un qui peut changer les rôles.

## Créer une commande {#raise}

1. Appuyez sur **Créer une commande**.
2. Choisissez **Vente** ou **Achat**, puis le **Client** ou le **Fournisseur**, selon le nom que prend le champ une fois un sens choisi; avant cela, il dit **Client ou fournisseur**. Depuis Réapprovisionner, c’est déjà **Achat**.
3. Ajoutez chaque article et sa quantité. Le prix peut attendre : laissé vide, la liste de prix du partenaire le fournit s’il en a une.
4. Appuyez sur **Créer en brouillon**. Rien ne bouge encore, et tout reste modifiable.
5. Une fois que le partenaire est d’accord, appuyez sur **Confirmer**.

La liste s’ouvre avec les clients d’abord pour une vente et les fournisseurs d’abord pour un achat, sous leur titre, puis une dernière ligne, **Autres partenaires** avec son nombre, qui ouvre tous les autres sur place. La saisie trouve n’importe qui, dans l’un ou l’autre groupe : une marque ne fait que placer un partenaire en premier, et n’en cache ni n’en refuse aucun (le guide des [Partenaires](/partners) dit ce qui compte comme client ou comme fournisseur). Quand le partenaire choisi n’est pas encore l’un de vos clients pour une vente, ou l’un de vos fournisseurs pour un achat, une ligne discrète sous le champ le dit, par exemple « Pas encore l’un de vos clients. Ce serait une première vente à ce partenaire. », et la commande se crée quand même. Passer de **Vente** à **Achat** garde le partenaire choisi.

Une vente confirmée réserve le stock dont elle a besoin, pour que personne ne promette deux fois les mêmes unités.

> Seule une personne qui peut créer des commandes voit **Créer une commande**, et seule une personne qui peut les modifier voit **Confirmer**, **Clore la commande** et **Annuler la commande**.

## Recevoir un achat {#receive}

1. Ouvrez l’achat confirmé.
2. Sur la ligne de l’article, choisissez **Recevoir**.
3. Choisissez où il va et combien est arrivé. Pour un article suivi par lot, saisissez le numéro de lot tel qu’imprimé sur la boîte, ou appuyez sur **Créer un code pour nous** si elle n’en montre aucun, et pour un nouveau lot choisissez sa **Date de péremption**, comme le fait **Recevoir du stock** dans Inventaire, qui dit aussi, sous un article qui n’est pas suivi par lot, qu’aucun lot n’est demandé, avec **Commencer le suivi par lot…** pour qui peut le commencer.

Si le reste d’une ligne ne viendra jamais, choisissez **Clore incomplète** sur la ligne : l’écart reste visible.

À côté de son statut, une commande confirmée dit combien est arrivé : **Non reçue**, **Reçue en partie** ou **Entièrement reçue**, et pour une vente **Non expédiée**, **Expédiée en partie** ou **Entièrement expédiée**; une vente déclarée sur un bon de consignation se lit **Vendu chez le magasin** au lieu d’Entièrement expédiée, et une vente déclarée sur un prêt **Vendu par le détenteur**, puisque rien n’a été expédié, et propose de clore dans ces mots. Une ligne close incomplète compte comme terminée, mais une commande dont chaque ligne a été close incomplète sans rien recevoir se lit **Non reçue**, et une quantité supérieure à la commande se lit tout de même **Entièrement reçue**. L’étiquette est calculée à partir des lignes, donc personne ne la fixe, et le filtre **Réception** de la liste (**Expédition** sur une liste de ventes, **Réception ou expédition** pour les deux) la limite à l’une d’elles, conservé dans l’adresse.

Sur un achat, **Réceptions** liste chaque livraison avec son lot et la personne qui l’a reçue, et se termine par **Tous les mouvements de** et le numéro de la commande, qui ouvre [Mouvements](/movements) pour elle; les **Expéditions** d’une vente se terminent de la même façon. Quiconque peut voir la commande voit les Réceptions, l’emplacement seulement s’il peut voir les emplacements; le lien, seulement s’il peut voir le stock.

## Renvoyer des marchandises à un fournisseur {#return}

Des marchandises arrivées endommagées, mauvaises, en trop, périmées ou rappelées retournent sur un retour au fournisseur, créé à partir de l’achat sur lequel elles sont arrivées.

1. Ouvrez l’achat confirmé ou clos, appuyez sur **Plus**, puis sur **Retourner au fournisseur…**.
2. Choisissez combien de chaque article retourne et, pour chaque ligne, son **Motif** et la **Réponse souhaitée**. Une ligne ne peut retourner que ce que l’achat a reçu, moins ce que d’autres retours détiennent déjà, et un article suivi par lot qu’un lot que l’achat a reçu.
3. Appuyez sur **Ouvrir le retour**. Rien ne quitte le stock tant que le retour n’est pas renvoyé.

Sur l’achat, **Retourné** s’affiche à côté de **Reçue** sur chaque ligne, **Reçue** ne baissant jamais, et **Gardé après retours** dit ce qui est resté : le reçu moins le renvoyé. Son onglet **Retours** liste chaque retour au fournisseur avec son statut et depuis combien de temps il attend. Un retour ne change pas ce qui est arrivé : un achat qui indiquait **Entièrement reçue** l’indique toujours, sauf quand une ligne repart pour être remplacée. Renvoyées avec **Remplacement** comme réponse souhaitée, ses marchandises reviennent sur la même ligne : l’achat indique **Reçue en partie**, le **Remplacement à venir** de la ligne dit combien, et **Recevoir** en prend jusqu’à autant de plus que ce qui a été commandé. Un achat clos est rouvert à ce renvoi, avec une ligne dans son historique. Le renvoi des marchandises, le document qui les accompagne et la réponse du fournisseur sont dans [Retours](/return-authorizations#supplier).

> Seule une personne qui peut modifier les commandes voit **Retourner au fournisseur…**. Pour le faire, demandez à une personne qui peut modifier les rôles.

## Expédier une vente {#ship}

1. Ouvrez la vente confirmée et appuyez sur **Expédier**.
2. Choisissez d’où elle part. **Expédier depuis** n’offre que les emplacements qui contiennent ce que la commande doit encore expédier, chacun avec son chemin et la quantité de la commande qui peut partir de là; celui qui expédie le plus vient en premier, déjà choisi. Ce peut être une tablette, ou un site ou une zone entière : depuis un site, chaque lot part de sa propre tablette, et l’expédition garde l’emplacement que vous avez choisi.
3. La quantité de chaque article est remplie avec ce qui peut partir de cet emplacement, et vous pouvez la réduire. Les lots sont pris par péremption la plus proche, jamais un lot périmé, ou **Choisir les lots** pour les choisir vous-même. Un lot dont la date de péremption n’a pas été saisie part quand même, avec une ligne ambre qui le nomme : sa date indique **Date de péremption à ajouter**, et le bordereau d’expédition n’en montre aucune tant qu’elle n’est pas ajoutée.
4. Ajoutez le transporteur et le numéro de suivi si vous les avez, puis appuyez sur **Expédier**.

Tout ce qui est listé part ensemble, ou rien ne part : mettez une ligne à 0 pour la laisser à plus tard. Le bordereau d’expédition et la facture partent de l’expédition, sous **Expéditions**. Là, un lot dont le code a été corrigé après le départ de l’expédition dit « expédié sous ASH-06O1 » sous son code actuel : le code sur les boîtes que le client a reçues.

Pas encore de transporteur ni de numéro de suivi? Expédiez sans eux. Une fois que vous les avez, appuyez sur **Modifier les détails de l’expédition** sur l’expédition, sous **Expéditions** : un champ vidé est effacé, et son bordereau d’expédition imprime ce que vous avez enregistré. Une expédition annulée les garde tels qu’ils étaient.

Une vente faite d’après le relevé d’un magasin sur un bon de consignation est confirmée et expédiée en une seule sauvegarde, depuis l’emplacement du magasin : sa page nomme le bon, et elle n’a pas de liste de prélèvement. Annuler son expédition annule la vente et remet les marchandises chez le magasin, comme le dit [Prêts et emprunts](/lent-records#report-sold).

> Seule une personne qui peut recevoir des marchandises voit **Recevoir**, et seule une personne qui peut expédier voit **Expédier**. Pour l’un ou l’autre, demandez à quelqu’un qui peut changer les rôles.

## Pourquoi une quantité est inférieure à la commande {#less}

Dans **Expédier**, chaque ligne est remplie avec ce qui peut partir de l’emplacement choisi, ce qui peut être moins que ce que la commande demande encore. Avant d’appuyer sur **Expédier**, une ligne ambre sous l’article dit pourquoi :

- D’autres commandes le réservent : les ventes confirmées qui passent avant celle-ci gardent leur stock, et cette commande n’y touche pas.
- Il n’est pas en stock à cet endroit : il se trouve à un autre emplacement, ou n’est pas encore arrivé.
- Il est périmé à cet endroit : voir ci-dessous.
- Le client exige plus de jours restants que le lot n’en a : voir ci-dessous.

Quand un emplacement plus haut expédie davantage, la ligne dit lequel choisir pour prendre le reste sur les tablettes qu’il contient. Choisir un autre emplacement remplit de nouveau chaque ligne et dit ce qui a changé. Le reste demeure sur la commande pour une prochaine expédition, et rien n’est refusé après **Expédier** à ce sujet. Quand rien ne peut partir de l’emplacement, **Expédier** est désactivé, et **Voir l’état du stock** ouvre l’article.

## Un lot périmé {#expired}

Un lot est périmé après son dernier jour : le jour même, il part encore. L’expédition et le lancement d’un ordre ne prennent jamais un lot périmé, qu’ils choisissent les lots eux-mêmes ou que vous les choisissiez, et un lot sans date de péremption, ou dont la date reste à ajouter, n’est jamais périmé. Dans **Choisir les lots**, un lot périmé est listé pour que vous le voyiez, indique **Expiré depuis 35 jours**, et n’accepte aucune quantité. La ligne sous le tableau dit quoi en faire : le retirer du stock dans Inventaire avec **Corriger le compte**, ou le renvoyer à son fournisseur avec **Retourner au fournisseur…** sur la page du lot, vers laquelle la ligne mène. Quand il reste trop peu de bon stock, la ligne avant **Expédier** et le refus disent combien sont périmés. Les actions propres à l’Inventaire, **Déplacer…**, **Sortie de stock…**, **Envoyer un échantillon…** et **Corriger le compte…**, prennent encore n’importe quel lot : c’est ainsi que le stock périmé sort.

## Un client qui exige des jours restants {#days-left}

Certains clients refusent le stock proche de sa péremption. Sur la page du partenaire, **Modifier** et **Jours restants exigés sur un lot** fixent combien de jours un lot doit encore avoir le jour où il part. L’expédition et la liste de prélèvement laissent alors de côté un lot qui en a moins, et la ligne avant **Expédier** dit combien en ont moins. Dans **Choisir les lots**, un tel lot indique « Moins de 180 jours restants » et ne prend rien à moins que vous tapiez une quantité : si le client l’accepte, choisissez-le, et il part avec une ligne ambre qui le dit. Un lot sans date de péremption est toujours pris, et une liste de prélèvement indique en haut les jours qu’exige le client.

## Imprimer une liste de prélèvement {#pick-list}

Une liste de prélèvement est un papier à porter jusqu’à la tablette. Sur une vente confirmée dont il reste quelque chose à expédier, appuyez sur **Liste de prélèvement**, à côté de **Expédier**; ou appuyez sur **Imprimer la liste de prélèvement** dans Expédier, pour imprimer depuis l’emplacement choisi là. Le PDF s’ouvre dans un nouvel onglet, dans votre langue, et liste ce qui peut partir maintenant de cet emplacement : chaque lot sur chaque tablette, dans l’ordre des tablettes, avec sa date de péremption et sa quantité, un espace pour ce que vous avez prélevé, une case à cocher, un espace pour un autre lot pris, et « Prélevé par » et « Vérifié par » au bas. Ce qui ne peut pas être prélevé est dit en haut.

Chaque impression est conservée et numérotée, et une nouvelle nomme celle qu’elle remplace. La page de la vente dit quand la dernière a été imprimée, laquelle et depuis où, avec **L’ouvrir de nouveau**. Une liste de prélèvement ne réserve rien : une autre commande peut prendre ses lots avant que vous expédiiez. Elle ne figure jamais parmi les documents du client.

La **Note de prélèvement** du formulaire de la commande est pour vos propres équipes, sur une vente seulement. Elle est imprimée en haut de la liste de prélèvement et affichée dans Expédier, et elle ne figure sur aucun document du client : ni le bordereau d’expédition, ni la facture, ni la facture pro forma.

> Seule une personne qui peut expédier voit **Liste de prélèvement** et **Imprimer la liste de prélèvement**. Pour en imprimer une, demandez à quelqu’un qui peut changer les rôles.

## Quand le papier et la tablette diffèrent {#paper}

Une fois une liste imprimée, **Expédier depuis** commence à l’emplacement d’où elle a été imprimée, et l’expédition la suit : chaque ligne que la liste couvre est remplie avec la quantité imprimée, depuis les lots imprimés, sous une ligne qui dit « Lots comme sur l’impression 1 ». **Utiliser les lots imprimés** y revient dans **Choisir les lots**. Quand la tablette n’est plus comme le papier le dit, on vous le dit avant **Expédier**, jamais après :

- Plus peut partir que la liste n’en indique, parce que du stock est arrivé depuis : une ligne simple dit combien de plus, et que réimprimer la liste vient d’abord, puisque personne ne les a prélevés, ou vous pouvez choisir les lots.
- Vous tapez une autre quantité, moindre ou plus grande : la ligne n’affiche plus les lots imprimés et vous demande de choisir les lots pour cette quantité. **Choisir les lots** s’ouvre avec les lots qu’elle prendrait, la date de péremption la plus proche d’abord : vérifiez-les sur la tablette, puis appuyez sur **Utiliser ces lots**.
- Un lot imprimé a quitté sa tablette ou est périmé depuis : une ligne ambre nomme le lot, ce que sa tablette contient maintenant et ce qu’il en manque. **Expédier** est refusé tant que vous n’avez pas choisi les lots ou réimprimé la liste, et le focus va au **Choisir les lots** de cette ligne.

L’expédition n’échange jamais un lot contre un autre sans vous le dire, et elle enregistre les lots partis, dont un rappel dépend.

## Quand Expédier exige une liste de prélèvement {#needs-list}

Votre organisation peut choisir, sous **Stock** dans ses paramètres, que chaque vente parte d’après une liste de prélèvement imprimée. Alors :

- Sans liste imprimée depuis l’emplacement choisi, Expédier le dit, **Imprimer la liste de prélèvement** est son bouton principal, et **Expédier** reste désactivé tant que la liste n’est pas imprimée. Une fois imprimée, Expédier la suit, comme plus haut.
- Une ligne absente de la dernière liste, par exemple ajoutée après l’impression ou expédiée en partie depuis, est nommée en ambre sous elle : imprimez la liste à nouveau, ou videz sa quantité pour expédier les autres lignes maintenant.
- Moins que la liste part quand même : **Choisir les lots**, et baissez-en un.

## Quand une expédition diffère de sa liste {#differs}

Une expédition qui suit une liste de prélèvement la garde. Dans l’onglet **Expéditions** de la vente, elle dit qui l’a expédiée et quand, et **Comme l’impression 1** ou **Diffère de l’impression 1**, un lien qui ouvre la liste telle qu’elle a été imprimée.

- Si elle diffère, un bloc ambre nomme chaque écart : moins ou plus d’un lot qu’imprimé, un lot absent de la liste, ou un lot imprimé qui n’est pas parti. Le stock sans lot est comparé par sa tablette. Une ligne laissée pour une expédition ultérieure n’est pas un écart.
- Quand vous choisissez les lots à la main, tapez une autre quantité que celle de l’impression, ou expédiez une ligne que la liste ne couvre pas, Expédier demande **Pourquoi elle diffère de l’impression 1**. L’application établit si elle diffère vraiment, et ne garde la raison que dans ce cas.
- Là où votre organisation expédie d’après une liste de prélèvement imprimée, la raison est requise : Expédier est refusé à ce champ tant que vous n’en donnez pas. Sinon, vous pouvez la laisser vide.
- Quand une ligne ambre dit qu’un lot imprimé manque sur sa tablette, **Voir ce qui a bougé** ouvre, dans un nouvel onglet, les mouvements de ce lot à cet endroit depuis l’impression, avec qui l’a déplacé et pourquoi. Ce que vous avez tapé dans Expédier reste.

Les écarts sont établis d’après le lot et la tablette eux-mêmes : un code de lot corrigé ou une tablette renommée plus tard n’y change rien. La raison ne change jamais après l’expédition.

## Les noms signés sur la liste {#signed}

La personne qui prélève et celle qui vérifie signent la liste de prélèvement à la main. Quand Expédier suit une liste, il demande les deux noms, sous **Selon la liste de prélèvement signée** : tapez chacun tel qu’il est signé sur le papier. Rien n’est rempli à votre place; le bouton à votre nom, à côté de chaque champ, le remplit.

- **Prélevé par** peut rester vide, sauf si votre organisation expédie d’après une liste de prélèvement imprimée : il est alors exigé.
- **Vérifié par** peut rester vide, sauf si votre organisation a aussi choisi qu’une deuxième personne vérifie chaque expédition : il est alors exigé, et doit nommer une autre personne que Prélevé par, majuscules ou non.
- L’onglet **Expéditions** de la vente montre les noms, avec qui l’a expédiée et quand. Un nom mal tapé se corrige dans **Modifier les détails de l’expédition**, et le journal d’activité garde le nom d’avant et celui d’après.

> Gardez le papier signé : c’est l’original. Les noms dans l’application en sont une copie tapée, et ne prouvent pas qui a signé.

## Terminer une commande {#finish}

Quand plus rien n’est attendu, appuyez sur **Clore la commande**, que tout soit arrivé ou non. Une fois tout reçu, la commande demande « Tout est arrivé. Clore la commande? » (sur une vente, « Tout a été expédié. Clore la commande? »; quand une ligne a été close incomplète, « Plus rien n’est attendu. Clore la commande? »), et **Clore la commande** la ferme. **Annuler la commande** n’est offert que tant que rien n’a bougé.

## Ce qu’un lien a choisi {#chips}

Les tuiles de l’accueil et ses boutons des retards ouvrent Commandes avec la liste déjà réduite ou triée. Chaque choix s’affiche en puce au-dessus de la liste : appuyez sur son × pour le retirer, et la liste s’élargit de nouveau.

- **Ventes seulement** ou **Achats seulement** : un seul sens.
- **Brouillon** ou **Confirmée** : un seul statut.
- **Reste à expédier**, **Reste à recevoir** ou **Reste à expédier ou à recevoir** : les commandes confirmées dont il reste des articles à expédier ou à recevoir, la date prévue la plus proche d’abord, jusqu’à ce que vous triiez par une colonne.
- **En retard** : parmi celles-là, celles prévues avant aujourd’hui.
- **Les plus anciennes d’abord** : les commandes créées en premier en haut, comme **Commandes · Brouillon** les ouvre depuis l’accueil, pour que le brouillon oublié depuis le plus longtemps se voie d’abord. Retirez cette option, et les plus récentes reviennent en premier.

## Les mots que vous verrez {#words}

- **Brouillon** : rédigée, pas encore convenue.
- **Confirmée** : convenue avec le partenaire. Son étiquette dit combien est arrivé, comme plus haut.
- **Reçue** ou **Expédiée** : close. Le filtre de la liste appelle les deux **Exécutées**, avec à côté une commande confirmée **Entièrement reçue** ou **Entièrement expédiée**. **Ouvertes**, c’est ce qui reste à faire : un brouillon, et une commande confirmée dont quelque chose doit encore arriver ou partir.
- **Annulée** : commande annulée avant tout déplacement de marchandises.
- **Close incomplète** : une ligne qui n’attend plus rien, son écart conservé.
- **En retard** : confirmée, avec encore quelque chose à expédier ou à recevoir, et prévue avant aujourd’hui.
- **Liste de prélèvement** : un papier pour la tablette, fait à partir d’une vente confirmée et numéroté à chaque impression.
- **Note de prélèvement** : une note sur une vente pour vos propres équipes, imprimée sur sa liste de prélèvement et affichée dans Expédier.
- **Client**, **Fournisseur** : ce qu’un partenaire compte comme, selon sa marque ou ses commandes, comme le dit le guide des [Partenaires](/partners#words). Le champ d’une nouvelle commande prend le mot de son sens, et dit **Client ou fournisseur** tant qu’aucun n’est choisi.
- **Autres partenaires** : la dernière ligne d’une liste de partenaires, qui ouvre sur place tous ceux qui ne sont pas en tête; personne n’est exclu.

## Si quelque chose est refusé {#refused}

- **Créer en brouillon** alors qu’il manque quelque chose n’envoie rien : sous chaque champ, un message dit quoi, comme « Choisissez Vente ou Achat. », « Choisissez un client. » ou « Ajoutez un article et sa quantité. », et vous êtes placé sur le premier.
- Une vente n’est confirmée qu’une fois que chaque article a un prix. Zéro est un prix.
- Une commande pour laquelle des marchandises ont déjà été déplacées ne peut pas être annulée. Choisissez plutôt **Clore la commande**.
- Aucun article ne peut être ajouté à une commande confirmée. Créez une nouvelle commande pour cet article.
- Un retour au fournisseur se crée sur un achat confirmé ou clos qui a reçu quelque chose : une vente, un brouillon et un achat annulé n’en acceptent aucun, et le refus dit de quoi il s’agit. Voir [Retours](/return-authorizations#refused).
- Une ligne ne peut plus changer une fois des marchandises reçues dessus. Choisissez **Clore incomplète** sur la ligne, et créez une nouvelle commande pour le reste.
- Un lot périmé ne peut pas être expédié, même choisi à la main. Retirez-le du stock avec **Corriger le compte** dans Inventaire, ou renvoyez-le à son fournisseur avec **Retourner au fournisseur…** sur la page du lot.
- Une vente dont la liste de prélèvement n’est plus à jour ne peut pas être expédiée tant que les lots ne sont pas réglés : un lot imprimé a quitté sa tablette ou est périmé, ou la quantité n’est pas celle qui a été imprimée. Choisissez les lots, ou réimprimez la liste.
- Un brouillon, une vente annulée ou entièrement expédiée, et un achat n’ont pas de liste de prélèvement.
- Là où votre organisation expédie d’après une liste de prélèvement imprimée, une ligne absente de la dernière liste imprimée depuis l’emplacement choisi ne peut pas partir. Imprimez la liste à nouveau, ou laissez la ligne de côté.
- Là où votre organisation expédie d’après une liste de prélèvement imprimée, une expédition qui diffère de sa liste demande une raison. Dites pourquoi dans **Pourquoi elle diffère de l’impression 1**.
- Là où votre organisation expédie d’après une liste de prélèvement imprimée, une expédition qui en suit une exige **Prélevé par**; là où une deuxième personne vérifie chaque expédition, **Vérifié par** aussi, une autre personne que Prélevé par. Tapez les noms tels qu’ils sont signés sur la liste.

Voir aussi [Factures](/invoices) et [Partenaires](/partners).

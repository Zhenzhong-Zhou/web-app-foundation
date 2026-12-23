# Inventaire

L’inventaire montre ce que vous avez et où : une ligne par code, qui s’ouvre sur les emplacements où il se trouve et sur les lots de chacun. D’ici, vous recevez le stock arrivé sans commande, vous le déplacez et vous corrigez un compte de stock. Son second onglet, **Réapprovisionner**, indique quels articles commencent à manquer, et les achète ou les fabrique. Le troisième, [**Feuilles de comptage**](/inventory#count), compte tout un emplacement d’un coup.

## Lire le stock {#stock}

Dans **Stock**, chaque ligne est un code, celui de l’étiquette d’une variante : un article offert en trois formats a donc trois lignes. La liste contient tous les codes qui sont en stock, qu’une vente confirmée attend, qui est à venir, ou qu’un point de commande surveille; **Afficher le stock vidé** ajoute les autres. Elle charge cinquante lignes à la fois, et **Afficher 50 de plus** ajoute les cinquante suivantes. Une ligne dit combien elle en montre : « 31 codes », ou « 50 sur 312 codes affichés » tant qu’il y en a d’autres. Retour depuis un article, un emplacement ou un lot ramène la liste telle que vous l’aviez laissée, avec toutes les lignes affichées, ses emplacements et lots ouverts, et la ligne d’où vous veniez au foyer.

- Le nom d’abord, son code en gris dessous, et son type. Appuyez sur le nom, ou sur la ligne, pour ouvrir la page de l’article.
- **Où** : le nombre d’emplacements qui en contiennent, comme « 2 emplacements ». Appuyez dessus pour ouvrir les emplacements, puis sur les lots d’un emplacement pour les ouvrir : les lots qui expirent en premier en haut, les périmés au-dessus, un lot sans date d’expiration en dernier. Le code d’un lot ouvre son suivi.
- **En stock** : chaque unité à chaque emplacement, utilisable ou non. Ce qui n’est pas utilisable est indiqué dessous, comme « Inutilisable : 12 » : périmé, remis à un ordre de fabrication, à un emplacement non disponible, prêté ou en consignation. Les marchandises prêtées ou en consignation sont à un emplacement lu « Chez » celui qui les détient, chaque bon un lien dessous, et leur ligne n’a aucune action, seulement une ligne qui nomme le bon sur lequel les reprendre, un lien vers lui. Voir [Prêts et emprunts](/lent-records#lend).
- **Libre** : ce que vous pouvez encore promettre, le stock utilisable moins ce qui est réservé, jamais sous 0. Ce que les commandes confirmées demandent au-delà est indiqué dessous, comme « 20 manquants »; appuyez dessus pour voir les commandes en attente.
- **Réservé** : gardé pour les ventes confirmées, la plus ancienne d’abord.
- **À venir** : ce que les achats confirmés et les ordres lancés doivent encore apporter, avec le premier jour prévu.
- **Statut** : **Bas**, **Épuisé** ou **Suffisant**, avec « Il en reste 10 · point de commande 36 » dessous pour un code qui a un point de commande. Appuyez sur la ligne pour voir où en est le code.
- **Expire en premier** : la première date de péremption du stock utilisable, ou « tout est périmé » quand toutes les unités en stock sont périmées; « — » quand rien n’expire.
- **Actions** : les actions de la ligne, plus bas.

Sous 600 px, chaque code est une carte avec **En stock** et **Libre**, qui disent dessous pourquoi Libre est moindre, comme « Inutilisable : 12, périmé » et « réservé : 30 », et **Filtres** contient ce que l’écran n’a pas la place d’afficher. De 600 à 899 px, **Réservé** et **À venir** quittent le tableau.

> Une personne qui ne peut pas voir les emplacements lit « 3 lots » à la place des emplacements, ouvre directement les lots, et n’a pas la liste **Emplacement**.

## Trouver du stock {#find}

- Les filtres rapides, sur leur propre rangée au-dessus de la recherche (sur un téléphone, dans **Filtres**), montrent seulement ce qu’ils nomment, chacun avec son total et ce qu’il compte, comme **Stock bas · 4 codes** : **Stock bas** (les épuisés aussi), **Épuisé**, **Expire bientôt** (les périmés aussi), **Périmés** et **En attente d’un coût**. Un total est le nombre de lignes que le filtre montre, les autres filtres restant actifs : appuyez sur l’un et la liste a cette longueur.
- **Type**, **Catégorie** et **Emplacement** réduisent la liste, et **Rechercher des articles, des codes ou des lots** trouve un code, le nom d’un article, ou le code d’un lot ou le lot du fournisseur. Un message dit quand rien ne correspond, avec **Afficher tout le stock**.
- Appuyez sur **En stock** ou **Expire en premier** en tête d’une colonne pour trier selon elle, et de nouveau pour inverser; le nom est le tri par défaut. Un code sans rien qui expire vient en dernier dans les deux sens. Libre n’est pas un tri.
- Choisissez un emplacement sous **Emplacement** et la liste montre ce qui s’y trouve : **En stock ici**, **Lots ici** et **Expire en premier ici** sont ceux de cet emplacement, tandis que **Libre, tous les emplacements** et **Réservé, tous les emplacements** comptent tous les emplacements, puisqu’une vente réserve un article, pas une tablette. Le code d’un lot cherché avec un emplacement choisi trouve ce lot à cet emplacement seulement.
- Chaque filtre, le regroupement et le tri sont dans l’adresse : un rechargement et le retour arrière les conservent. **Exporter** écrit les lignes que la liste montre, avec ses filtres, dans les mots de l’écran et dans votre langue.

## Regrouper par lot {#lots}

Choisir **Lot** sous **Regrouper par** change la liste en une ligne par lot à chaque emplacement : le lot qui expire en premier en haut, les périmés au-dessus, les emplacements d’un lot ensemble, chacun disant « 1 sur 2 emplacements » pour que ses lignes se lisent comme un seul lot. Appuyez sur **Article**, **Emplacement** ou **Quantité** en tête d’une colonne pour trier selon elle, de nouveau pour inverser; **Date de péremption** remet l’ordre habituel. Ses filtres sont **Stock bas**, **Expire bientôt**, **Périmés**, **En attente d’un coût** et **Détails à ajouter**, les lots dont la date de péremption ou le lot du fournisseur reste à ajouter; il n’y a pas de filtre **Épuisé**, puisqu’un article épuisé n’a pas de lots, et le choisir dit « Les articles épuisés n’ont pas de lots. » avec **Regrouper par article** pour revenir. Un lot dont la date de péremption n’est pas encore connue indique **Date de péremption à ajouter** partout où sa date s’affiche, et reste utilisable : il n’est jamais compté parmi les périmés ni ceux qui expirent bientôt. Un lot créé ici indique **Lot du fournisseur à ajouter** sous son code tant que le lot du fournisseur n’est pas donné.

La tuile **Expire bientôt** de l’accueil ouvre cette vue, les plus proches d’abord, les périmés en tête, et compte ces lignes.

## Recevoir du stock {#receive}

1. Appuyez sur **Recevoir du stock**.
2. Choisissez l’article. S’il est encore à venir sur un achat, Inventaire demande d’abord **De quelle livraison s’agit-il?**, avec chaque commande, ce qui reste à venir et quand : choisissez sa commande et appuyez sur **Continuer**; la fenêtre **Recevoir** de cette commande s’ouvre, avec ce qui reste à venir déjà saisi. Choisissez **Hors commande** pour du stock arrivé sans commande, et continuez ici.
3. Répondez à **Pourquoi n’y a-t-il pas de commande?** : **Stock d’ouverture**, **Retourné**, **Un échantillon** ou **Autre**, avec une note au besoin; de qui il provient va sous **Reçu de**, qui place d’abord les clients pour **Retourné** et les fournisseurs pour tout autre motif, les autres derrière **Autres partenaires**. Du stock trouvé lors d’un comptage n’est pas une réception : **Trouvé lors d’un comptage** ouvre **Corriger le compte** avec l’article et l’emplacement.
4. Choisissez l’emplacement où il va, sous **Vers**. Seuls les emplacements qui contiennent directement du stock sont proposés.
5. Saisissez la quantité, dans l’unité de l’article.
6. Pour un article suivi par lot, saisissez le numéro de lot tel qu’imprimé sur la boîte; dessous, le champ dit s’il s’agit d’un de ses lots, auquel la réception s’ajoute, ou d’un nouveau lot. Sans lot sur la boîte, appuyez sur **Créer un code pour nous** : le code est créé à l’enregistrement, et le message le nomme, pour l’inscrire sur la livraison, avec **Copier le code**. Pour un nouveau lot, choisissez sa **Date de péremption** : **À une date**, **Pas encore connue** ou **N’expire pas**, au départ comme le dernier lot de l’article, ou à **Pas encore connue** pour un code créé pour nous. Le lot du fournisseur d’un code créé ici peut être donné alors ou plus tard, dans **Modifier le lot…**. Pour un article qui n’est pas suivi par lot, une ligne sous lui dit qu’aucun lot n’est demandé; pour qui peut commencer le suivi, elle se termine par **Commencer le suivi par lot…**, qui pose sa question par-dessus la fenêtre, et une fois le suivi commencé, les champs du lot s’affichent, ce que vous avez saisi gardé. Les **Actions** de l’article dans **Stock**, la ligne sous **Par emplacement et lot** sur sa page et son tableau **Variantes** l’offrent aussi : voir [Commencer le suivi par lot](/items#tracking).
7. Appuyez sur **Recevoir**.

Les marchandises envoyées par un fournisseur pour un achat sont reçues sur sa commande, pour que la commande se ferme et que le stock ne soit compté qu’une fois : ici en la choisissant, ou dans [Commandes](/orders). Le stock reçu ici n’a pas de coût tant qu’un coût n’est pas défini dans [Valeur du stock](/costs); il figure alors sous **En attente d’un coût**.

## Déplacer, sortir du stock ou corriger {#move}

Chaque ligne a ses **Actions**, selon ce qu’elle est :

- La ligne d’un article : **Déplacer…**, **Sortie de stock…**, **Envoyer un échantillon…** et **Corriger le compte…**; **Recevoir du stock…**, l’article déjà choisi; **Mouvements** et **Modifier le point de commande…**; et, pour un article pas encore suivi par lot, **Commencer le suivi par lot…** (voir [Commencer le suivi par lot](/items#tracking)). Quand l’article est un seul lot à un seul emplacement, les quatre premières agissent dessus directement. Sinon, le menu dit qu’un lot est à choisir ensuite, et la ligne s’ouvre sur ses lots sous « Choisissez le lot à déplacer », chaque lot avec ses propres Actions. Sans rien en stock, Déplacer, Sortie de stock et Envoyer un échantillon sont grisés, la raison en dessous; Corriger le compte ouvre ses emplacements et ses lots vidés; un article jamais en stock à cet endroit dit de le recevoir d’abord.
- La ligne d’un emplacement : son nom, un lien vers tous les mouvements à cet endroit, de tous les articles; ses **Mouvements** à cet endroit, **Prêter…**, et **Compter cet emplacement…**, qui ouvre [Nouvelle feuille de comptage](/inventory#count) avec l’emplacement déjà choisi.
- La ligne d’un lot : **Déplacer…**, **Sortie de stock…**, **Envoyer un échantillon…** et **Corriger le compte…**; **Déplacer vers un autre lot…**, **Modifier le lot…** et **Tracer le lot**; **Mouvements**; et **Prêter…**. Un lot vidé dit quand il l’a été.

Ce que fait chacune :

- **Déplacer…** : vers un autre emplacement, comme du quai vers une tablette.
- **Prêter…** : des marchandises qui partent chez un client, à un salon ou à un atelier de réparation pour un temps et sont dues en retour. Elles restent à vous, dans En stock et la valeur du stock. Voir [Prêts et emprunts](/lent-records#lend).
- **Sortie de stock…** : du stock qui part sans commande. Les marchandises d’un client partent de sa vente, dans Commandes.
- **Envoyer un échantillon…** : un don, avec la personne à qui il a été remis (les clients sont listés d’abord), pour qu’un rappel puisse le retrouver.
- **Corriger le compte…** : combien la tablette contient de plus ou de moins que ce qui est enregistré, pourquoi, et ce qui s’est passé.
- **Ajouter au compte…**, à la fin des emplacements et des lots ouverts d’un article, sous « Du stock trouvé là où il n’a jamais été? » : du stock trouvé à un emplacement, ou dans un lot, que l’article n’a jamais eu. Choisissez l’emplacement et, pour un article suivi par lot, **Un de ses lots** ou **Un nouveau lot**, son numéro tel qu’imprimé sur la boîte et que l’article n’a pas encore. Ce que vous ajoutez au compte est en attente d’un coût dans [Valeur du stock](/costs) s’il entre dans un nouveau lot, si l’article n’a encore aucun coût, ou tant qu’une partie du stock qu’il rejoint attend encore le sien.
- **Déplacer vers un autre lot…** : une partie d’un lot, à un emplacement, vers un autre lot du même article, un qu’il a ou un nouveau, saisi ou créé pour nous, avec une note qui dit pourquoi. Un nouveau lot reprend la date de péremption et le lot du fournisseur du premier lot, à modifier s’il s’agit vraiment d’une autre production. Le mouvement n’est ni une entrée ni une sortie, et le coût suit le stock : un coût donné plus tard à une livraison suit la partie qui est passée à un autre lot, et du stock qui attend encore un coût l’attend aussi dans le nouveau lot. La traçabilité du lot le suit, de sorte qu’un rappel du premier lot atteint aussi ceux qui ont reçu le second.
- **Modifier le lot…** : le lot du fournisseur, ajouté quand on le connaît, et la **Date de péremption**, qu’on passe de **À une date** à **Pas encore connue** ou **N’expire pas**. Un code imprimé sur les boîtes est grisé; une personne qui peut l’indiquer coche **Nous avons inventé ce code; rien ne l’imprime** quand rien ne l’imprimait, pour que le code puisse être corrigé et le lot du fournisseur ajouté. Une fois enregistré, il reste indiqué, dans le journal d’activité. C’est aussi un bouton sur la page du lot.
- **Tracer le lot** et **Mouvements** : où le lot est allé, et ses mouvements.
- **Modifier le point de commande…** : le point de commande de l’article, plus bas.

> Toute personne qui peut voir le stock voit **Mouvements** et **Tracer le lot**. Seule une personne qui peut déplacer du stock voit **Recevoir du stock** et ce qui change le stock, seule une personne qui peut corriger les comptes voit **Corriger le compte…**, **Ajouter au compte…** et **Compter cet emplacement…**, et seule une personne qui peut modifier les commandes voit **Retourner au fournisseur…**.

## Compter un emplacement {#count}

Le troisième onglet de l’inventaire, **Feuilles de comptage**, les liste. Une feuille de comptage liste ce que contient un emplacement : vous le comptez ligne par ligne, tous les écarts sont corrigés en une seule fois, et il reste une trace de qui a compté et de ce qu’il contenait. Comptez quand rien n’y est reçu ni expédié : une ligne dont le stock bouge pendant le comptage doit être recomptée.

1. Appuyez sur **Nouvelle feuille de comptage…**, choisissez l’**Emplacement à compter** et appuyez sur **Commencer le comptage**. Ce peut être une tablette, ou un emplacement qui en contient d’autres, et qui prend alors toutes ses tablettes. La feuille liste chaque article et lot en stock à cet endroit, sous un numéro comme CNT-000001. Depuis Stock, ouvrez un article sur ses emplacements : **Compter cet emplacement…**, dans les **Actions** d’un emplacement, ouvre la même fenêtre avec cet emplacement déjà choisi.
2. Tapez chaque quantité et quittez le champ : elle est enregistrée, avec **Enregistré** et l’heure. La quantité théorique, ce que disent les registres, n’est pas montrée pendant le comptage.
3. Appuyez sur **Terminer le comptage**. Les comptes sont alors fermés et la feuille passe à la vérification.
4. À la vérification, lisez **Quantité théorique**, **Quantité comptée** et **Écart**. Pour renvoyer des lignes, cochez-les et appuyez sur **Recompter…**; pour enregistrer les corrections, appuyez sur **Soumettre le comptage**.

- Une ligne vide est Non comptée, jamais zéro. Elle n’écrit rien et garde sa quantité enregistrée. Quand il n’y en a pas, tapez 0. Terminer le comptage et Soumettre nomment les lignes non comptées avant de continuer.
- Vous trouvez quelque chose que la feuille ne liste pas? Appuyez sur **Ajouter une ligne : il y a autre chose ici…** sous la dernière ligne, puis choisissez l’article, un de ses lots s’il est suivi par lot, et la tablette s’il y en a plusieurs. Sa quantité théorique est zéro : ce que vous comptez est donc corrigé comme Trouvé. Un lot que l’article n’a pas encore s’ajoute avec **Ajouter au compte…** dans Stock, et un article déjà listé sur cette tablette se compte sur sa propre ligne.
- Ce que la vérification peut faire : renvoyer des lignes à recompter, soumettre la feuille ou l’annuler. Une ligne renvoyée est recomptée à l’aveugle, et les autres lignes ne peuvent pas être saisies.
- Ce qu’elle ne peut pas faire : modifier une quantité comptée. Une ligne dont le stock a bougé depuis qu’elle a été listée est marquée **Stock modifié depuis la liste**, et **Soumettre le comptage** reste grisé jusqu’à ce qu’elle soit recomptée.
- Si votre organisation a fixé [une tolérance](/settings/organization#count-sheets), une ligne dont l’écart la dépasse affiche **Hors tolérance**, et **Soumettre le comptage** est grisé tant qu’elle n’a pas été recomptée une fois. Une ligne renvoyée garde son premier comptage : la vérification, la feuille soumise et son CSV montrent les deux.
- Le **Motif**, à la vérification, dit à quel titre chaque écart est corrigé : Erreur de comptage s’il y en a moins que la quantité théorique, Trouvé s’il y en a plus. **Changer le motif…** permet de choisir Endommagé, Périmé ou Perdu, par exemple, et d’ajouter une note. La correction dans les [Mouvements](/movements), la feuille soumise et son CSV gardent les deux. Une ligne renvoyée les perd, puisqu’elle est recomptée.
- **Soumettre le comptage** enregistre une correction pour chaque ligne qui présente un écart, toutes ou aucune. La feuille ne change plus ensuite et ne peut pas être annulée : corrigez une quantité mal comptée avec une nouvelle feuille, ou avec **Corriger le compte…**.
- L’**Exactitude**, sur une feuille soumise, est le nombre de lignes conformes sur les lignes comptées. Les lignes non comptées sont laissées de côté, et le pourcentage est arrondi vers le bas : il n’affiche 100 % que si toutes les lignes comptées sont conformes.
- **Imprimer** ouvre la feuille en PDF, et **Télécharger le PDF** l’enregistre. Avant la soumission, c’est un papier pour compter : une ligne où écrire chaque quantité, et aucune quantité théorique, peu importe qui l’imprime. Écrivez les quantités à la main, puis tapez-les sur la feuille. Une fois soumise, c’est le document à classer : quantité théorique, quantité comptée, écart et résultat, qui a compté et qui a soumis. Une feuille annulée n’a rien à imprimer.
- Une feuille soumise se télécharge avec **Télécharger le CSV**, et **Ses 2 mouvements** ouvre les [Mouvements](/movements) de ses seules corrections.
- Si votre organisation a choisi qu’une feuille est [soumise par quelqu’un qui ne l’a pas comptée](/settings/organization#count-sheets), **Soumettre le comptage** est grisé pour toute personne qui en a compté une ligne : demandez à un collègue autorisé à corriger les comptes.
- Avant la soumission, **Plus**, **Annuler la feuille de comptage** l’abandonne : rien n’est enregistré dans le stock, et le numéro n’est pas réutilisé.

Un emplacement est refusé, avec la marche à suivre, tant qu’une feuille ouverte le couvre, lui-même ou un emplacement au-dessus ou en dessous; s’il n’a rien en stock; s’il compte plus de 500 lignes; si un emplacement retiré qu’il contient a encore du stock; et s’il est lui-même retiré. Les marchandises prêtées ou en consignation ne se comptent pas sur une feuille.

> Toute personne qui peut voir le stock voit les feuilles de comptage. Saisir les quantités et terminer le comptage revient à qui peut déplacer le stock. Seule une personne autorisée à corriger les comptes commence une feuille, voit la quantité théorique à la vérification, renvoie des lignes, soumet ou annule.

## Ce que chaque total compte {#counts}

Un nombre sur un filtre ou une tuile compte une seule sorte de chose, dit laquelle à côté, comme **Stock bas · 4 codes** ou **Expire bientôt · 2 lots**, et c’est la même partout.

- **Stock**, par article, compte des codes : un total de **Stock bas** de 4, ce sont quatre codes, où qu’ils soient.
- **Stock**, par lot, compte des lots à chaque emplacement : un lot à deux emplacements fait deux lignes et compte deux fois.
- **Réapprovisionner**, et **Stock bas** sur l’accueil, comptent des codes : un article dont trois codes sont sous leur point en compte trois.
- **Expire bientôt** sur l’accueil compte des lots à chaque emplacement, les lignes de la vue par lot.
- **Articles** compte des articles : son **Stock bas** compte un article une seule fois, quel que soit le nombre de ses codes bas, et son badge dit « Bas · 1 sur 3 codes ». Voir [Articles](/items#rows).

## Points de commande {#reorder-points}

Un point de commande est le niveau sous lequel un article commence à manquer : en dessous de ce niveau, l’article est indiqué comme ayant un stock bas ici, sur l’accueil et dans les notifications, avec ce qu’il faut commander. Un article sans point de commande n’est jamais considéré comme ayant un stock bas.

1. Dans **Réapprovisionner**, appuyez sur **Ajouter un point de commande**, ou choisissez **Modifier le point de commande…** dans les **Actions** d’un article de **Stock**.
2. Choisissez l’article, et s’il est **Acheté** ou **Fabriqué**. Fabriqué est choisi pour vous quand l’article a une recette active.
3. Saisissez le **Point de commande**, dans l’unité de l’article, et choisissez combien commander.
4. **Aujourd’hui** montre où en est l’article maintenant et après la commande suggérée. Appuyez sur **Ajouter un point de commande**, ou sur **Enregistrer** pour une modification.

Des marchandises prêtées ou en consignation sont en stock mais inutilisables, donc un article peut devenir bas pendant qu’elles sont dehors : sa ligne dit combien elle a laissé de côté comme prêté, et quand le premier retour est prévu, et combien comme en consignation.

Les actions de chaque ligne proposent **Modifier le point de commande**, **Stock de l’article** et **Retirer le point de commande**. Retirer un point de commande ne change ni le stock ni les commandes de l’article. Un article abandonné garde son point de commande, mais n’est jamais considéré comme ayant un stock bas.

> Toute personne qui peut voir le stock voit la liste. Seule une personne qui peut définir les points de commande voit **Ajouter un point de commande**, **Modifier le point de commande…** et les actions de chaque ligne : au départ, le propriétaire seul, jusqu’à ce qu’un rôle le permette.

## Où en est un article {#position}

Pour un article, **Il en reste** = utilisable + à venir − encore requis : le stock aux emplacements marqués disponibles, moins les lots périmés et ce qui a été remis aux ordres de fabrication; plus les bons de commande confirmés qui restent à recevoir et la production des ordres lancés qui reste à venir; moins les commandes clients confirmées qui restent à expédier. Ainsi, un bon de commande déjà créé ne déclenche pas une nouvelle commande. En une ligne, cela se lit « Il en reste 10 · point de commande 36 », et appuyer dessus ouvre la page de l’article à [État du stock](/items#stands), qui énumère ce qui compose chaque chiffre.

Un article est **Bas** sous son point, **Épuisé** à zéro ou moins, et **Suffisant** autrement. Une ligne sous la liste dit combien de codes elle montre, comme « 4 codes ». La liste s’ouvre avec les plus grandes quantités à commander en premier; appuyez sur **Statut** pour mettre d’abord les plus loin sous leur point, ou, sur un téléphone, choisissez **Stock bas d’abord** sous **Tri**. **Stock bas** montre aussi les épuisés. Ouvrez une ligne avec « Qui attend · 2 commandes », qui dit combien de commandes l’attendent, pour voir ce qui compose ce qu’il en reste et quelles commandes sont en retard; sur un téléphone, où chaque article est une carte, touchez la ligne qui dit combien il en reste, qui ouvre le stock de l’article.

## Combien commander {#how-much}

- **Juste assez** : le manque, pour revenir au point.
- **Quantité fixe** : par multiples entiers, comme un fournisseur vend par caisses. S’il manque 1 500 unités et que les commandes se font par 1 000, cette règle suggère 2 × 1 000.
- **Jusqu’à un maximum** : remplit jusqu’à un niveau au-dessus du point.

Les bons de commande et les ordres de fabrication en brouillon s’affichent **En brouillon**. Ils ne comptent pas comme à venir, puisqu’un brouillon peut ne jamais partir, mais leurs quantités sont déduites de la **Commande suggérée**. Si les brouillons couvrent le manque d’un article dont le stock est bas, sa case indique **Déjà dans un brouillon**, pour éviter une deuxième commande.

## Commander ou fabriquer les articles dont le stock est bas {#order}

- **Acheté** : appuyez sur **Acheter** et sa quantité sur la ligne, ou cochez-en plusieurs et appuyez sur **Acheter les 2 articles sur un seul bon de commande** dans la barre qui apparaît. Un nouveau bon de commande s’ouvre avec une ligne par article, pour la quantité suggérée. Choisissez le **Fournisseur**, vérifiez les quantités et les prix, et appuyez sur **Créer en brouillon**.
- **Fabriqué** : **Fabriquer** et sa quantité sur sa ligne ouvre un ordre de fabrication avec sa recette active, la commande suggérée et ce qu’il utilise.

Rien n’est enregistré tant que vous ne le créez pas, et ce que vous créez s’affiche aussitôt sur la ligne. Quand un article passe sous son point de commande, la vérification horaire suivante en avertit les personnes concernées dans les notifications, une seule fois jusqu’à ce que son stock remonte : ceux qui peuvent créer des commandes pour un article acheté, ceux qui peuvent planifier la production pour un article fabriqué.

> Seule une personne qui peut créer des commandes peut choisir des lignes, et seule une personne qui peut planifier la production voit **Fabriquer**.

## Les mots que vous verrez {#words}

- **Réservé** : gardé pour une vente confirmée.
- **Libre** : du stock qui peut être promis, donné en échantillon ou utilisé en production.
- **Non disponible** : un emplacement dont le stock n’est pas à expédier, comme un casier de retours à vérifier, ou de marchandises qui attendent de retourner à un fournisseur.
- **Expire bientôt** : un lot qui expire dans le nombre de jours fixé par votre organisation.
- **Date de péremption à ajouter** : un lot dont la date de péremption n’est pas encore connue. Il reste utilisable, et n’est jamais compté parmi les périmés ni ceux qui expirent bientôt.
- **Périmés** : les lots dont la date de péremption est passée. Comme filtre, la liste n’affiche que ceux-là, les dates de péremption les plus anciennes d’abord, jusqu’à ce que vous le retiriez.

## Si quelque chose est refusé {#refused}

- Le stock peut aller seulement dans un emplacement sans sous-emplacement. Si l’emplacement choisi en contient, choisissez-en un à l’intérieur.
- Rien ne part d’un emplacement marqué non disponible. Déplacez d’abord le stock vers un emplacement disponible.
- Le stock réservé pour une vente confirmée ne peut pas servir à autre chose. Expédiez-le sur cette vente, ou prenez seulement ce qui est libre.
- Du stock périmé, ou remis à un ordre de fabrication, est sur la tablette mais ne réserve rien pour personne. En prendre quand une autre commande a besoin du stock utilisable est refusé, avec le nombre d’unités périmées ou remises, et un lien vers la page de l’article, où ses emplacements montrent lesquelles.
- Un code de lot imprimé sur les boîtes ne peut pas être renommé. Déplacez plutôt le stock vers le bon lot.
- Des marchandises prêtées ou en consignation sont à un emplacement fait pour leur détenteur et ne bougent que sur leur bon : Déplacer, Sortie de stock et les autres refusent cet emplacement, et un déplacement vers un autre lot y dit de les reprendre d’abord.
- Un déplacement vers un autre lot demande une note, et un lot du même article autre que celui qu’il quitte. Le refus dit lequel.
- Un article a un seul point de commande. Modifiez celui qu’il a : le refus y mène.
- Un point de commande et ses quantités sont supérieurs à zéro, et un maximum est supérieur au point.

Voir aussi [Mouvements](/movements), [Tracer un lot](/lots#trace), [Commandes](/orders#raise) et [Production](/production#plan).

# Production

Un ordre de fabrication consomme des composants et produit un article fini, fabriqué par vous ou par un fabricant à façon. Il lui faut une recette, qui se trouve sur la page de l’article.

## Planifier un ordre {#plan}

1. Appuyez sur **Planifier un ordre**.
2. Choisissez ce que vous fabriquez sous **Fabrication de**, et sa **Recette**. Les articles qui ont une recette viennent en premier, sous **Avec une recette**; les autres sont sous **Pas encore de recette**, et un ordre de l’un d’eux peut être planifié, mais pas lancé tant que sa recette n’est pas mise en vigueur.
3. Saisissez la **Quantité à fabriquer**. Les quantités de composants sont calculées d’après la recette et la quantité saisie.
4. Choisissez où il est **Fabriqué à** : les composants y sont sortis, et la production y est reçue.
5. Choisissez le **Fabricant à façon** : **Nous le fabriquons nous-mêmes** reste en tête, puis les fournisseurs, les autres derrière **Autres partenaires**. Appuyez sur **Planifier l’ordre**. Rien ne bouge encore.

> Seule une personne qui peut planifier des ordres voit **Planifier un ordre**.

## Trouver un ordre {#find}

Production liste les ordres du plus récent au plus ancien. Chaque ligne nomme son **Article**, son nom puis son code, puisque la **Référence** d’un ordre est facultative; **Créé** est le jour où il a été planifié. Tapez une partie du nom ou du code de l’article, ou de la référence, dans **Rechercher** pour trouver un ordre, et appuyez sur un statut pour ne voir que les ordres qui y sont.

## Lancer un ordre {#release}

1. Ouvrez l’ordre planifié et appuyez sur **Lancer**.
2. Sous **Prélever les composants dans**, choisissez l’emplacement de prélèvement. Les lots sont pris par péremption la plus proche, jamais un lot périmé, ou **Choisir les lots** pour les choisir vous-même. Un lot périmé est listé, indique **Expiré depuis 35 jours** et n’accepte aucune quantité. Si l’ordre est fabriqué à cet endroit même, un composant indique **Déjà sur place** et n’offre pas **Choisir les lots** : rien n’est déplacé maintenant, et **Clore l’ordre** en prélèvera les lots, la péremption la plus proche d’abord, et jamais un lot périmé.
3. Appuyez sur **Lancer**. La recette est copiée sur l’ordre et les composants sont déplacés vers le lieu de fabrication; modifier la recette ensuite ne peut donc pas changer cet ordre.

> Seule une personne qui peut lancer des ordres voit **Lancer** et **Annuler l’ordre**.

## Enregistrer la production et clore {#close}

1. À mesure que des unités sont terminées, appuyez sur **Enregistrer la production** et saisissez la **Quantité produite cette fois**, dans le même lot ou un nouveau. Un lot fabriqué sur plusieurs jours s’enregistre petit à petit. La **Date de péremption** d’un nouveau lot est remplie avec celle du lot le plus tôt dont il est fabriqué, et ne peut pas être plus tardive : un lot ne survit jamais à ses composants. Pour un ordre fabriqué là où ses composants se trouvent déjà, c’est le lot que la clôture prendrait en premier, donc la date est une prévision jusqu’à la clôture : si le stock y change d’ici là, vérifiez-la de nouveau.
2. Quand l’ordre est terminé, appuyez sur **Clore l’ordre** et saisissez ce qui a été **Réellement utilisé**. Plus que prévu ne pose pas de problème; les composants inutilisés restent à l’emplacement de fabrication et doivent être rangés manuellement. Un ordre sans production enregistrée est signalé d’abord, avec **Enregistrer la production…** pour l’enregistrer maintenant; **Clore quand même** le clôt comme un ordre qui n’a rien produit, et le coût de ses composants est une perte pour l’ordre. Un ordre clos ne peut pas être rouvert.

> Seule une personne qui peut terminer des ordres voit **Enregistrer la production** et **Clore l’ordre**.

## Les mots que vous verrez {#words}

- **Recette** : ce dont un article est fait. La version qu’utilisent les ordres est celle mise en vigueur sur la page de l’article.
- **Composant** : ce qu’une recette consomme.
- **Lot** : ce qu’un ordre fabrique, tracé comme un lot reçu.
- **Planifié**, **En cours**, **Terminé** : un ordre avant son lancement, après, et une fois clos.

## Si quelque chose est refusé {#refused}

- Un ordre sans recette peut être planifié mais pas lancé. Créez une recette sur la page de l’article et mettez-la en vigueur, puis lancez.
- Un emplacement à court d’un composant ne peut pas lancer l’ordre. Avant d’appuyer sur **Lancer**, la fenêtre dit ce qui manque parmi les lots encore valides, et ce qui est périmé : un lot périmé n’est jamais pris, alors retirez-le du stock dans Inventaire avec **Corriger le compte**, ou renvoyez-le à son fournisseur avec **Retourner au fournisseur…** sur la page du lot. Déplacez-y d’abord du bon stock, ou prenez-le à un autre emplacement. Le stock réservé pour des ventes confirmées n’est pas pris.
- Un ordre fabriqué là où ses composants se trouvent déjà ne déplace rien au moment de **Lancer**, et **Clore l’ordre** les prend à cet endroit. La fenêtre dit l’écart avant le début de la production, et la clôture est refusée, en disant combien sont périmés, quand il reste trop peu de bons lots. Un complément à la clôture ne prend jamais un lot périmé, mais les lots remis à l’ordre servent quand même à cet endroit, périmés depuis ou non : ils ont quitté la tablette au lancement.
- Une licence expirée, pas encore en vigueur ou retirée peut empêcher un lancement, selon la [politique de licences](/settings/organization#licences). Une personne autorisée à accorder une dérogation peut lancer l’ordre en donnant un motif, qui sera conservé sur l’ordre.
- Un nouveau lot ne peut pas se périmer après les lots dont il est fabriqué, rester sans date quand ils en ont une, ni se périmer aujourd’hui ou avant. Donnez la date proposée dans **Date de péremption**, ou une date plus tôt. Si un lot remis à l’ordre est déjà périmé, sa date est acceptée : le lot est périmé dès sa fabrication, alors retirez-le du stock dans Inventaire avec **Corriger le compte**.
- L’annulation ne remet pas les composants sortis en place : quelqu’un doit les déplacer.

Voir aussi [Articles](/items) et [Tracer un lot](/lots).

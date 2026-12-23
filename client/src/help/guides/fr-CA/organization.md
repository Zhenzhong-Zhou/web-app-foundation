# Organisation

La façon dont l’organisation fonctionne ici : son profil, ses finances, ses documents, son stock, son image de marque et sa sécurité, chacun dans un onglet. Tout le monde peut les consulter.

> Seule une personne qui peut modifier les paramètres de l’organisation voit les boutons d’enregistrement, et les onglets **Image de marque** et **Sécurité**.

## Profil {#profile}

Sous **Profil**, chaque facture imprime le nom, le numéro de taxe et l’adresse du vendeur, tels qu’ils étaient le jour de son émission.

1. Remplissez le **Nom de l’organisation**, le **Numéro d’inscription aux taxes** et l’**Adresse du siège**, en enregistrant chacun.
2. Sous **Ce que nous faisons**, écrivez une ligne sur ce que fait l’organisation, dans vos propres mots, puis appuyez sur **Enregistrer ce que nous faisons**. L’Accueil l’affiche à chaque membre, sous la date.
3. Choisissez le **Fuseau horaire** de l’entreprise, puis appuyez sur **Enregistrer le fuseau horaire**. Il fixe le jour de l’organisation, par exemple quand une licence expire.

Tout télécharger et fermer l’organisation se trouvent à la fin de l’onglet.

## Finances {#money}

Sous **Finances**, définissez la **Devise de base**, celle dans laquelle le stock est évalué, avant l’arrivée du stock : ce qui est reçu avant attend un coût. La **Liste de prix de vente par défaut** sert aux clients qui n’ont pas de liste à eux.

## Documents {#documents}

Sous **Documents**, indiquez la langue dans laquelle les articles sont nommés, et celle dans laquelle les documents s’impriment. Chaque section a son propre bouton d’enregistrement, désactivé tant que rien n’a changé.

1. Sous **Noms d’articles**, choisissez **Les articles sont nommés en** : la langue dans laquelle le propre nom de chaque article, celui donné lors de son ajout, est saisi. Une nouvelle organisation commence avec la langue de la personne qui l’a créée; une organisation d’avant indique **Non défini** tant que la langue n’est pas choisie, et une fois choisie, elle peut être changée mais pas effacée.
2. Sous **Noms exigés sur les documents**, cochez chaque langue dans laquelle chaque article d’un document doit avoir un nom : un document qui s’imprime dans cette langue ne peut pas être émis tant que l’un d’eux n’en a pas. La langue dans laquelle les articles sont nommés est déjà cochée, avec la mention **Satisfait par le propre nom de chaque article**. Tant qu’une langue est cochée et qu’aucune n’est choisie, une ligne invite à en choisir une.
3. Appuyez sur **Enregistrer les noms d’articles**. Choisir une langue demande d’abord une confirmation.
4. Sous **Langues des documents**, choisissez la langue des bordereaux d’expédition, des factures et des notes de crédit, **Les documents s’impriment en** et **Également en** pour une feuille bilingue, puis appuyez sur **Enregistrer les langues des documents**. Les documents déjà faits gardent les leurs.
5. Sous **Logo sur les documents**, dites si les factures, les notes de crédit et les bordereaux d’expédition impriment le logo, puis appuyez sur **Enregistrer le logo sur les documents**. Tant qu’il n’y a pas de logo, la section invite à en ajouter un sous **Image de marque**.

Choisir une langue demande d’abord une confirmation. Elle dit combien de propres noms compteront comme des noms dans cette langue, et que rien n’est traduit. Un nom déjà conservé dans cette langue et identique au propre nom est supprimé comme une copie. Un nom qui diffère est listé à côté du propre nom : choisissez celui à garder sur chaque ligne, ou appuyez sur l’en-tête d’une colonne pour le choisir sur toutes les lignes affichées; **Seulement ceux qui restent** n’affiche que les lignes à choisir. Le bouton qui commence par **Nommer les articles en** enregistre le choix, et le message dit combien de copies ont été supprimées et d’articles renommés. Cette action est irréversible : la langue peut être changée, jamais effacée, et les noms supprimés ne peuvent pas être récupérés.

## Numérotation {#numbering}

Sous **Documents**, chaque type de document a sa propre série. Une modification s’applique à partir du prochain document; un numéro déjà attribué ne change jamais.

1. Saisissez le **Préfixe**, ou partez d’un format courant. Ajoutez la date avec ses boutons, en **{YYYY}**, **{YY}**, **{MM}** ou **{DD}** : avec l’année, les factures s’impriment sous la forme INV-2026-0455.
2. Choisissez les **Chiffres**, et quand la série **Recommence** : jamais, chaque année, chaque mois ou chaque jour.
3. Fixez le **Prochain numéro**, appuyez sur **Enregistrer la numérotation**, puis sur **Modifier la numérotation**.

Les **Codes de lot** sont numérotés ici aussi : les codes créés pour un nouveau lot à sa réception, L-2026-11-21-1 par défaut, qui recommencent à 1 chaque jour. Leur préfixe ne contient que des majuscules, des chiffres, le signe - et la date, et sous le prochain code, la ligne indique combien de codes tiennent en 20 caractères, ce que porte le champ de lot d’un code-barres, en ambre quand moins de 10 000 tiennent en un an ou au total. La date d’un code de lot est le jour où il est créé. Un code dépasse 20 caractères quand son compteur dépasse ses chiffres, comme le numéro d’un document, et aucune réception n’est refusée pour cela.

## Licences au lancement {#licences}

Sous **Stock**, choisissez ce que fait le lancement d’un ordre quand la licence de sa recette n’est pas encore en vigueur, ou a expiré. Une licence retirée est toujours refusée.

1. Pour **Pas encore en vigueur** et pour **Expirée**, choisissez **Refuser**, **Refuser sauf dérogation, avec un motif**, ou **Permettre, et l’enregistrer**.
2. Cochez **La recette doit avoir une licence pour permettre le lancement d’un ordre de fabrication** si chaque ordre en a besoin, puis appuyez sur **Enregistrer la politique de licences**.

## Expédition {#shipping}

Sous **Stock**, choisissez si une vente part seulement d’après une liste de prélèvement imprimée. Désactivé, par défaut, une liste de prélèvement peut être imprimée ou non.

1. Activez **Expédier exige une liste de prélèvement**, puis appuyez sur **Enregistrer l’expédition**.
2. Dès lors, **Expédier** refuse une ligne que la dernière liste de prélèvement imprimée depuis son emplacement ne couvre pas : imprimez-en une d’abord, sur la page de la vente ou dans Expédier. Moins que la liste part quand même, en choisissant les lots; une ligne expédiée en partie depuis l’impression exige une nouvelle liste.

Tant qu’il est activé, une expédition qui suit une liste exige aussi **Prélevé par**, le nom signé sur celle-ci. Dessous, **Une deuxième personne vérifie chaque expédition** demande aussi **Vérifié par**, une autre personne que Prélevé par; laissez-le désactivé là où une seule personne prélève et vérifie. Désactiver **Expédier exige une liste de prélèvement** le désactive aussi.

À côté, **Renvoyer exige le numéro de retour du fournisseur** empêche un retour au fournisseur de partir tant qu’il n’a pas le numéro du fournisseur : **Renvoyer** le dit en rouge et ne peut pas être utilisé. Désactivé, par défaut, un numéro manquant n’est qu’un avertissement en ambre, et les marchandises partent quand même.

Le choix vaut pour toute l’organisation, chaque site de la même façon, et chaque changement figure dans le journal d’activité, avec qui l’a fait et quand.

## Feuilles de comptage {#count-sheets}

Sous **Stock**, choisissez si une feuille de comptage exige une deuxième personne, et à partir de quel écart une ligne doit être recomptée. L’option désactivée, par défaut, la personne qui a compté une feuille peut aussi la soumettre, et la feuille indique alors qu’une seule personne a fait les deux.

1. Activez **Une feuille de comptage est soumise par quelqu’un qui ne l’a pas comptée**, puis appuyez sur **Enregistrer les feuilles de comptage**.
2. Dès lors, **Soumettre le comptage** est grisé, avec la raison, pour toute personne qui a compté une ligne de la feuille. Une autre personne autorisée à corriger les comptes la soumet.

Laissez-le désactivé là où une seule personne compte et soumet.

En dessous, **Tolérance (%)** est vide par défaut, et tout écart peut alors être soumis. Avec 2, une ligne dont la quantité comptée s’écarte de plus de 2 % de la quantité théorique doit être recomptée une fois avant que la feuille soit soumise; 0 demande un second comptage pour chaque écart.

Les deux choix valent aussi pour les feuilles déjà ouvertes, et chaque changement figure dans le journal d’activité, avec qui l’a fait et quand.

## Image de marque {#branding}

Sous **Image de marque**, choisissez l’apparence de l’application pour tout le monde ici.

1. Sous **Logo**, appuyez sur **Téléverser un logo**. Horizontal ou carré, il s’affiche en haut de la barre latérale, et s’imprime sur les factures, les notes de crédit et les bordereaux d’expédition, sauf si **Documents** en décide autrement.
2. Sous **Logo carré**, appuyez sur **Téléverser un logo carré** pour les petits espaces, comme la barre latérale repliée. La ligne en dessous indique ce qui s’y affiche sans lui.
3. Choisissez une **Couleur** et la teinte de la **Barre latérale**, puis appuyez sur **Enregistrer l’apparence**.

## Déconnexion après inactivité {#idle-sign-out}

Sous **Sécurité**, réglez la déconnexion après inactivité pour les ordinateurs partagés.

1. Sous **Après**, choisissez la durée sans utilisation, de 15 minutes à 4 heures, ou **Désactivé**.
2. Sous **S’applique à**, choisissez seulement les connexions sans **Garder ma session ouverte**, ou tout le monde, puis appuyez sur **Enregistrer**.

Une minute avant, un avertissement propose **Rester connecté**. Le réglage ne peut que raccourcir une session, jamais l’allonger.

## Les mots que vous verrez {#words}

- **Adresse du siège** : l’adresse du vendeur que chaque facture imprime.
- **Dérogation** : un ordre lancé malgré sa licence, son motif conservé.

## Si quelque chose est refusé {#refused}

- Aucune facture n’est émise tant que l’adresse du siège n’est pas définie.
- La devise de base ne peut plus changer une fois que du stock porte une valeur dans cette devise.
- Choisir la langue dans laquelle les articles sont nommés n’enregistre rien tant qu’une ligne à choisir n’a pas de choix : la ligne dit **Choisissez celui à garder**.
- Un nom qui a changé pendant que la confirmation était ouverte n’enregistre rien : elle le dit et affiche de nouveau la liste, une ligne disparue nommée, une nouvelle marquée, les autres choix conservés.
- Au plus 500 noms qui diffèrent peuvent être choisis à la fois. Modifiez-en d’abord quelques-uns avec **Modifier les noms** sur leurs articles, puis choisissez de nouveau.
- Un prochain numéro inférieur à un numéro déjà attribué est refusé; le plus bas permis est proposé.
- Deux types de documents avec le même préfixe imprimeraient les mêmes numéros : donnez à chacun le sien.
- Un logo carré doit être presque carré, au plus 5 : 4 dans un sens comme dans l’autre, et faire au moins 128 pixels de côté. Utilisez une image large comme logo principal.

Voir aussi [Taux de change](/settings/exchange-rates), [Listes de prix](/settings/price-lists) et [Articles](/items#variants).

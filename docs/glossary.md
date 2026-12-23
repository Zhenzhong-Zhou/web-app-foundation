# Glossary

The words the app uses for its domain, fixed per language before anything
is translated (ADR-054), so one concept is one word everywhere. A
translation that disagrees with this file is wrong, even if it reads well;
change the file first, then every catalogue that uses the word.

Drafted with the French and Chinese catalogues. **Not yet reviewed by
someone fluent:** that review is a manual check before the release that
offers either language (MC-1405).

## Terms

| English | Français (Canada) | 简体中文 | Notes |
| --- | --- | --- | --- |
| Item | Article | 物品 | Anything the company keeps, of any type: the page, the menu, the top bar's group (ADR-092). In the code, API and database it is `product`, a row of `products`; new names use `product`, and no file is renamed (#553). |
| Product | Produit | 商品 | The goods it sells, and only those: the type, and its tab (ADR-092). Not 产品, which Chinese keeps only in the licences' regulatory terms. In the code that type is `good`; `product` there means any item (#553). |
| Products / Raw materials / Packaging / Supplies / Samples / Equipment | Produits / Matières premières / Emballages / Fournitures / Échantillons / Équipement | 商品 / 原材料 / 包装材料 / 耗材 / 样品 / 设备 | An item's type, each its tab's name (ADR-092). 耗材 is what the accounts call 低值易耗品. |
| Product / Raw material / Packaging / Supply / Sample / Equipment | Produit / Matière première / Emballage / Fourniture / Échantillon / Équipement | 商品 / 原材料 / 包装材料 / 耗材 / 样品 / 设备 | One item's type, in the singular: under the item's name on its page, Edit's Type and Add's choice (#548). The tabs and the pickers' groups keep the plural; Chinese has one word for both. |
| Variant | Variante | 规格 | The thing counted: "60ct". |
| Category / Uncategorised | Catégorie / Sans catégorie | 分类 / 未分类 | Items' grouping, one tree per organization; an item is in one or none (ADR-092). |
| Code | Code | 编码 | A variant's own code, on its label, documents and every CSV; once SKU · UGS · SKU (ADR-092). The organization's export keeps its column's name, `sku`. |
| English / French / Chinese (a name's language) | anglais / français / chinois | 英文 / 法文 / 中文 | The language a name or a text is written in, inside a sentence: has no English name, n’a pas de nom en anglais, 没有英文名称, and Edit names' 名称（英文）. Chinese says 英文 and 法文, as the exports' columns do (英文名称), never 英语 and 法语, which name the language as spoken or learned; a table beside `languageWord` holds the three, in the server's `translate.ts` and the client's `locales.ts`. Every other reader keeps Intl's names (ADR-054's November 2026 amendment). |
| Lot | Lot | 批次 | A traced quantity with a code and an expiry. |
| Location | Emplacement | 存放地点 | A shelf, bin or site stock sits in: 存放地点 at every depth, a building, a room or one slot on a shelf. 库位 went (#837, ADR-054's December 2026 amendment): it is true of the innermost alone and reads as one slot on a shelf, close to 货位, so a reader took a warehouse, a store or a plant for a slot. A place named for its use is that use and 地点, each a row of its own below, and the rule is under Writing conventions, How it reads. |
| Site / Zone / Aisle / Shelf / Bin | Site / Zone / Allée / Tablette / Casier | 场所 / 区域 / 通道 / 货架 / 货位 | A location's type by depth, outermost first. 场所 is true of a warehouse, a store and a plant alike; 站点 read as a stop or a website (#837). |
| Stock | Stock | 库存 | |
| Movement | Mouvement | 库存变动 | |
| Partner | Partenaire | 合作伙伴 | A customer, a supplier, or both. New order's field never reads Partner: it reads Customer selling, Supplier buying and Customer or supplier before a direction is chosen, Client / Fournisseur / Client ou fournisseur, 客户 / 供应商 / 客户或供应商 (ADR-026's amendment for #818). |
| Customer | Client | 客户 | |
| Supplier | Fournisseur | 供应商 | |
| Customer or supplier | Client ou fournisseur | 客户或供应商 | New order's field while no direction is chosen; selling it reads Customer, buying Supplier, never Partner (ADR-026's amendment for #818). |
| Counts as | Compte comme | 算作 | The heading of the Partners list's column of labels, Customer and Supplier: what a partner counts as, by a tick or by a confirmed order, in the words of Edit's line, "Counts as a customer already" (ADR-026's amendment for #818, review 49). |
| Customers / Suppliers / Other partners | Clients / Fournisseurs / Autres partenaires | 客户 / 供应商 / 其他合作伙伴 | A partner picker's groups: whoever counts as a customer, or as a supplier, first under that heading, and everyone else folded into one last row, Other partners (5), Autres partenaires (5), 其他合作伙伴（5）, opened in place (ADR-026's amendment for #818). Customers and Suppliers are also the Partners list's filter; History names an export by it, or by Retired, after Only: Only Customers, Seulement Clients, 仅 客户; Only Retired, Seulement Retirés, 仅 已归档 (S3a). |
| They are | Ce partenaire est | 这个合作伙伴是 | A partner's two marks in Add a partner and Edit, each a tick with its line: A customer: We sell to them. / Un client : nous lui vendons. / 客户：我们卖给对方。, and A supplier: We buy from them, or they make goods for us. / Un fournisseur : nous lui achetons, ou il fabrique pour nous. / 供应商：我们向对方采购，或由对方代工。 Optional: a mark puts a partner first in the pickers and refuses nothing. The labels Customer and Supplier, on its page and in Partners, say what it counts as, by its mark or a confirmed order or a run; Edit says when an order or a run gives the label while the tick is off (ADR-026's amendment for #818). |
| Sales order | Commande client | 销售订单 | |
| Purchase order | Bon de commande | 采购订单 | |
| Shipment | Expédition | 发货 | |
| Packing slip | Bordereau d’expédition | 装箱单 | |
| Receipt (receiving) | Réception | 收货 | Goods arriving, not a sales receipt. |
| Invoice | Facture | 发票 | |
| Credit note | Note de crédit | 贷项通知单 | |
| Return authorization (RMA) | Autorisation de retour | 退货授权 | |
| Recipe | Recette | 配方 | An item's bill of materials. |
| Production run | Ordre de fabrication | 生产订单 | |
| Batch | Lot | 批次 | What a run makes; the same word as a received lot. |
| Component | Composant | 物料 | What a recipe consumes. |
| Release (a run) | Lancer | 下达 | Copies the recipe and issues the components. |
| Promote (a recipe) | Mettre en vigueur | 启用 | Makes a draft the recipe new runs use. |
| Contract manufacturer | Fabricant à façon | 代工厂 | |
| Licence | Licence | 许可证 | NPN and similar product licences. |
| Price list | Liste de prix | 价目表 | |
| Tax code | Code de taxe | 税码 | |
| Organization | Organisation | 组织 | The tenant: a company using the app. |
| Invitation | Invitation | 邀请 | To join an organization that exists (ADR-077). The page calls an organization invitation one too. |
| Organization invitation | Invitation à créer une organisation | 创建组织的邀请 | The operator's link to set up a new organization, as its Owner (ADR-078). The page says Set up / Créer / 创建. |
| Start an organization | Créer une organisation | 创建组织 | An account with no organization making one, where registration is open (ADR-078). |
| Sign in / Sign out | Se connecter / Se déconnecter | 登录 / 退出登录 | |
| Email (address) | Courriel | 电子邮箱 | Quebec usage. |

The words on the screens that the guides (ADR-079) lean on, by area, each
as the catalogues word it.

### Roles and people

| English | Français (Canada) | 简体中文 | Notes |
| --- | --- | --- | --- |
| Owner | Propriétaire | 所有者 | A role: everything, including settings and closing the organization. |
| Admin | Administrateur | 管理员 | A role: the day-to-day work, and inviting members. |
| Viewer | Lecteur | 查看者 | A role: reads, and changes nothing. |
| Member | Membre | 成员 | Someone who belongs to an organization. The page is Members / Membres / 成员. |
| Role | Rôle | 角色 | What a member may do there. |
| Permission | Permission | 权限 | One thing a role allows, such as See prices on orders: a checkbox in the role editor (ADR-080). Not *autorisation* in French, which is a return authorization. |
| Made role | Rôle créé ici | 本组织创建的角色 | A role the organization made, from a template (modèle, 模板) or a copy, shown as named in every language (ADR-080). Roles marks it Made here / Créé ici / 本组织创建, beside Built in / Intégré / 内置. |
| Move everyone to… | Déplacer tout le monde vers… | 全部移至… | On a role's page: everyone holding it moves to another role (ADR-080). |
| Remove from the organization | Retirer de l’organisation | 从组织中移除 | Ends a member's access; their account and their work's name stay (ADR-080). Leave / Quitter / 离开 is the member's own. |
| Invitation link | Lien d’invitation | 邀请链接 | |
| Revoke (an invitation) | Révoquer | 收回 | |

### Pages

| English | Français (Canada) | 简体中文 | Notes |
| --- | --- | --- | --- |
| Home | Accueil | 首页 | |
| Getting started | Premiers pas | 入门指引 | A new organization's first steps, on Home (ADR-058). |
| Tile | Tuile | 磁贴 | One kind of work on Home, under What needs you today: its count, opening its list (ADR-091). Home's guide names it; the screen does not. Chinese says 磁贴, not 卡片, which the welcome card (欢迎卡片) is (ADR-091's review). A tile and the filter it opens share one name, the plainer of the two, each held in its row below: Low stock, Expiring soon, Waiting for a cost, To issue, Open, To ship back, Waiting for the supplier, In progress, Licences expiring. Where that word alone does not say what it is about, the page's name goes first, the word after it still the filter's: Stock value · Waiting for a cost, Invoices · To issue, Production · In progress, Orders · Draft (发票 · 待开具, Factures · À émettre; decision 47a); on Returns, its tab's list, Returns from customers · Open, Returns to suppliers · To ship back and Returns to suppliers · Waiting for the supplier (ADR-098, S11a, S13a). |
| More | Plus | 更多 | Beside Home's main action, a menu of the other actions the member may take (ADR-091). |
| Customise Home | Personnaliser l’accueil | 调整首页 | The button at the right of What needs you today, and what it opens: each person's own order of Home's tiles, which are hidden, and whether Recently opened shows, on every device they use (ADR-091, amended November 2026). Up and Down (Monter, Descendre; 上移、下移) move a tile, as its handle (poignée, 手柄) drags it (Faire glisser, 拖动); Hide and Show (Masquer, Afficher; 隐藏、显示) take it off and back; Done (Terminé, 完成) saves. |
| Hidden tiles | Tuiles masquées | 已隐藏的磁贴 | Customise Home's list below the tiles, each with Show; a hidden tile's late items still show in the panel of what is late. |
| Reset to default | Rétablir l’ordre par défaut | 恢复默认 | In Customise Home: the order the person's role gives, the drafts hidden and Recently opened on, saved by Done. |
| People | Personnes | 同事 | Everyone in the organization, and how to reach them (ADR-063). |
| Audit log | Journal d’audit | 审计日志 | |

### Order statuses

| English | Français (Canada) | 简体中文 | Notes |
| --- | --- | --- | --- |
| Draft | Brouillon | 草稿 | Written, not yet agreed. |
| Orders · Draft | Commandes · Brouillon | 订单 · 草稿 | Home's drafts tile, its page's name first and Orders' Draft filter after it; hidden until a person shows it in Customise Home, never late (ADR-091, amended November 2026). |
| Confirmed | Confirmée | 已确认 | Agreed with the partner. Editing a line of a confirmed order says in its direction's word what changes: "agreed with the customer" on a sale, convenu avec le client, 与客户的约定, and the supplier on a purchase (S6a, ADR-026's amendment for #818). |
| Received / Shipped | Reçue / Expédiée | 已收货 / 已发货 | Closed: the one status, in its direction's word (ADR-041). |
| Not received / Partly received / All received | Non reçue / Reçue en partie / Entièrement reçue | 未收货 / 部分收货 / 已全部收货 | How much of a confirmed purchase has come, beside its status on Orders and the order's page (#605, ADR-093): worked out from its lines, a line closed short counting as done, every line closed short with nothing in Not received (113a), and gone once the order is closed. Once nothing is due its page asks to close it; where a line was closed short, "Nothing more is expected. Close the order?" / « Plus rien n’est attendu. Clore la commande? » / 不再有货要来或要发。关闭订单？ All received is not Received, the status a person gives it by closing it. Orders' filter by it is Receiving / Réception / 收货进度, its empty choice Any / Toutes / 不限. |
| Not shipped / Partly shipped / All shipped | Non expédiée / Expédiée en partie / Entièrement expédiée | 未发货 / 部分发货 / 已全部发货 | The same for a sale, its filter Shipping / Expédition / 发货进度. A sale reported from a consignment record reads Sold at the store, Vendu chez le magasin, 在对方处售出, in place of All shipped, and from a loan Sold by the holder, Vendu par le détenteur, 在对方处售出 (ADR-099, amended; review 18). With sales and purchases listed together the filter names both: Receiving or shipping, Réception ou expédition, 收发货进度; Partly received or shipped, Reçue ou expédiée en partie, 部分收货或发货. |
| Cancelled | Annulée | 已取消 | |
| Open / Fulfilled | Ouvertes / Exécutées | 未完成 / 已完成 | The list's filters: Open, a draft and a confirmed order with something still to come or go; Fulfilled, an order closed and a confirmed one All received or All shipped (#698). A list they leave empty names the filters on, with Show all orders / Afficher toutes les commandes / 显示全部订单. |
| Late | En retard | 逾期 | An outstanding order past its expected day, in the organization's day: Orders' filter, and its chip "2 days late" / « 2 jours de retard » / 逾期 2 天. Home's panel of what is late counts these with the items out and the lots and licences expired (ADR-091). Never "overdue". |
| Oldest first | Les plus anciennes d’abord | 最早的在前 | Orders' chip for the list by when each order was made, the oldest at the top, where no column is sorted: Home's drafts tile opens it so (ADR-057's amendment; ADR-091, amended November 2026). Removing it lists newest first again. |

### Shipping

| English | Français (Canada) | 简体中文 | Notes |
| --- | --- | --- | --- |
| Close short / Closed short | Clore incomplète / Close incomplète | 短缺关闭 / 已短缺关闭 | A line that expects no more, its shortfall kept (ADR-034). |
| Kept after returns | Gardé après retours | 退货后留下 | An order's line: what stayed once the returns are taken off, shipped less returned on a sale, received less shipped back on a purchase, worked out by the server (#25). A column of the order's items, after Returned and Credited; on a purchase, with Returned, only once something went back (review 6). |
| Carrier | Transporteur | 承运商 | |
| Tracking number | Numéro de suivi | 运单号 | |
| Edit shipment details | Modifier les détails de l’expédition | 编辑发货信息 | A shipment's carrier and tracking number after Ship, each optional there and emptied to clear it (ADR-097, S15a). |
| Pick list / Print pick list | Liste de prélèvement / Imprimer la liste de prélèvement | 拣货单 / 打印拣货单 | A paper to carry to the shelf, made from a confirmed sale with something still to ship, numbered by print: Print 1, Impression 1, 第 1 次打印. It is the organization's own paper, never among a customer's documents, and in the language of whoever opens it (ADR-097). French says *prélèvement*, goods taken from a shelf, as Release's "Prélever les composants dans" does. |
| Ship needs a pick list | Expédier exige une liste de prélèvement | 发货前要先有拣货单 | The organization's choice, on its Stock tab under Shipping, Expédition, 发货, off by default: while on, Ship refuses a line the latest pick list printed from the place chosen does not cover (ADR-097, R14). |
| As Print 1 / Differs from Print 1 / Why it differs | Comme l’impression 1 / Diffère de l’impression 1 / Pourquoi elle diffère | 与第 1 次打印相同 / 与第 1 次打印不同 / 为什么与第 1 次打印不同 | A shipment beside the pick list it followed, on the order's Shipments tab, and the reason asked at Ship where it differs, worked out by the server (ADR-097, R15). Production systems call a difference a pick exception; the app says *differs*, *écart* in a list of them, 差别. |
| Picked by / Checked by | Prélevé par / Vérifié par | 拣货人 / 复核人 | The names signed by hand on a pick list, typed into Ship as signed, never chosen from the members; the words the list's PDF prints beside its two blanks. Kept on the shipment and corrected in Edit shipment details; the signed paper stays the original (ADR-097, R16). |
| A second person checks each shipment | Une deuxième personne vérifie chaque expédition | 每次发货由第二个人复核 | The organization's second choice, under Ship needs a pick list and only while it is on, off by default: while on, Checked by is needed too, another name than Picked by (ADR-097, R16, S33a). |
| Picking note | Note de prélèvement | 拣货说明 | A sale's note for the organization's own people, printed at the top of its pick list and shown in Ship, never on a customer's document (ADR-097). |
| Days left needed on a lot / Customer needs 180 days left | Jours restants exigés sur un lot / Le client exige 180 jours restants | 批次所需剩余天数 / 客户要求剩余 180 天 | A customer's minimum shelf life, on its partner: the days a lot must have left on the day it ships, a lot with fewer not picked for its orders unless chosen by hand (ADR-097, 2a). Said as days left, never "shelf life", which is the item's whole life. |
| Ship from | Expédier depuis | 发货地点 | An order's Ship: the place a shipment leaves from; the organization's choice Ship needs a pick list says it so too. A place named for its use, as Writing conventions' How it reads says (#837, ADR-054's December 2026 amendment). |
| From | Depuis | 来源地点 | A shipment's column on an order's Shipments tab, and a movement's source in a refusal, source location, emplacement source: 来源地点. Its pair is Destination location, 目标地点, under Stock (#837). |
| Pick from | Prélever à | 拣货地点 | The place a pick list is printed from, on its paper and beside its print; a refusal says the place picked from the same way (#837). |
| Deliver to | Livrer à | 送货至 (the field) / 送货场所 (in a sentence) | The Site a purchase is delivered to, said in a sentence about it: where an order is delivered no longer changes once it is fulfilled or cancelled (#837). |

### Stock

| English | Français (Canada) | 简体中文 | Notes |
| --- | --- | --- | --- |
| On hand | En stock | 现有 | Every unit at every place, usable or not: 现有 is 现有可用 and 现有不可用 together (ADR-093). |
| Held | Réservé | 已预留 | Kept for a confirmed sale (ADR-045). |
| Free | Libre | 可分配 | What can still be promised: usable stock less what is held, never below 0 (ADR-093). Chinese says 可分配, the word warehouse systems use for stock still to be committed (94a): never 可用 alone, which also reads as Usable's 现有可用, nor 可售, wrong for a raw material. |
| Short | manquant(s) | 缺 | Backordered said in a line: what confirmed orders want beyond what they hold, "20 short", « 20 manquants », 缺 20 (ADR-093). |
| Not usable | Inutilisable | 现有不可用 | On hand that is not usable, its reason beside it in the words the app already uses: expired, 已过期; issued to a run, 已领用; at a place not available, 不可发货 (ADR-093). The pair of Usable's 现有可用; never bare 不可用, which reads as the opposite of a usable place or lot. |
| Where it stands | État du stock | 库存情况 | The item's page's first section: its stock, what is held and coming, and its position (ADR-093). |
| Group by / Item / Lot | Regrouper par / Article / Lot | 分组 / 按物品 / 按批次 | Inventory's grouping, by item or by lot (ADR-093). |
| Expires first | Expire en premier | 最早到期 | A row's lot that expires soonest. Where every unit on hand has expired: all expired, tout est périmé, 全部已过期 (#611). |
| In / Out / Balance | Entrée / Sortie / Solde | 收入 / 发出 / 结存 | Movements for one code, as a stock card reads (ADR-093). |
| moved / counted in neither / Moved | déplacé / ni en entrée ni en sortie / Déplacé | 移库 / 不计入收入和发出 / 移库 | A move between two of a code's places, read across every place: neither In nor Out, its row saying how many moved once, in grey, "moved 20 each, counted in neither", « déplacé 20 unités, ni en entrée ni en sortie », 移库 20 个，不计入收入和发出; with several items "moved 20 each"; the stock card export's column, Moved (ADR-093, 118a and 114). The reason stays Moved / Déplacé / 移库. |
| Opening balance | Solde d’ouverture | 期初结存 | A stock card's balance at its date range's start. |
| Closing balance | Solde de clôture | 期末结存 | A stock card's balance at its date range's end: the opening, plus In, less Out. |
| When: Today / This week / Last 30 days / Choose dates… / Any time | Quand : Aujourd’hui / Cette semaine / Les 30 derniers jours / Choisir les dates… / N’importe quand | 时间：今天 / 本周 / 最近 30 天 / 选择日期… / 不限时间 | Movements' When, one menu, with This month, Last month and This year as the other lists' Period says them; each period with its days beside it, one that holds today ending today, on the organization's calendar (135a); a week starts on Monday, lundi, 周一, for every reader and language (ISO 8601, 137a); Choose dates… opens From and To with Clear and Apply (ADR-093, review 1). Any time, where the other lists' Period keeps Any date. |
| From / To (Choose dates…) | Du / Au | 起始日 / 结束日 | Choose dates…'s two fields, each a day, both included (ADR-093, review 1). A field's name, never a sentence around it: not 自 … 起 or 截至 … (review 22, S19). |
| was / Recorded as | anciennement / Enregistré sous | 原编码 | The code a movement was recorded under, where it differs from today's: a row's "was VITC-90", « anciennement VITC-90 », 原编码 VITC-90, and its export's column beside Code (ADR-093, review 54). |
| Backordered | En rupture | 缺货待发 | |
| Not available | Non disponible | 不可发货 | A location whose stock is not for sending (ADR-042). Not 不可用, which reads as Usable's opposite. |
| Correct the count | Corriger le compte | 更正库存数量 | Records an adjustment. |
| Count it in… | Ajouter au compte… | 盘盈入库… | Correct the count for stock found where the item has never been, at a place or in a lot it never had; its reason found, 盘盈 (ADR-093, #628). Its name for a screen reader carries the code, "Count it in VITC-100…", « Ajouter VITC-100 au compte… », 盘盈入库 VITC-100… (105a). |
| Which lot / One of its lots / A new lot | Quel lot / Un de ses lots / Un nouveau lot | 哪个批次 / 已有批次 / 新批次 | Count it in's choice of lot, neither chosen at first: one the item has, or one made with the count. |
| Ship out | Sortie de stock | 出库 | Inventory's action that sends stock out with no order; an order's Ship stays Expédier / 发货. |
| Received / Shipped / Moved / Corrected / Made / Used in a run / Sampled / Returned | Reçu / Expédié / Déplacé / Corrigé / Fabriqué / Utilisé en fabrication / Envoyé en échantillon / Retourné | 收货 / 发货 / 移库 / 调整 / 生产 / 消耗 / 样品 / 退货 | A movement's reason in the boards' words, the same in Movements' Reason column, its filter and its chip, an item's Latest movements, the export, the Activity log and Help (ADR-093, 100a, 136a), with its capital wherever it stands alone, in lower case inside a sentence: a correction's detail after a colon, Corrected: found, Corrigé : trouvé, 调整：盘盈, and the no-result line's "No movements match: sampled". French agrees with Motif. Chinese keeps the reasons' words below and Receipt's and Shipment's above. |
| Reason code | Code du motif | 原因代码 | Movements' export's column after Reason: the reason's stable code, receipt, shipment, transfer, adjustment, production, consumption, sample or return, never translated, so exports in two languages can be put together (ADR-093, 138b). |
| Miscount / Damaged / Expired / Lost / Found | Erreur de comptage / Endommagé / Périmé / Perdu / Trouvé | 计数错误 / 损坏 / 过期 / 丢失 / 盘盈 | A correction's detail, Correct the count's Why, with its capital in its menu, in lower case after its reason, Corrected: found (136a). |
| Lot changes | Changements de lot | 批次变更 | Movements' Reason filter's one option, and its chip, for every lot change, stock put from one lot into another at one place, counted in neither In nor Out: it finds all three kinds, and no row says it, each reading as its action below (ADR-094, R16, U1). |
| Lot tracking started / Moved to another lot / Back from before lot tracking | Suivi par lot commencé / Déplacé vers un autre lot / Revenu d’avant le suivi par lot | 已开始按批次跟踪 / 转入其他批次 / 开始按批次跟踪前的库存退回 | A lot change's reason, the name of the action that made it, on Movements, an item's Latest movements, the export and the Activity log, never "Lot changed: …"; its place written once, with no arrow. Its change in grey: "put 900 each into a lot", « mis 900 unités dans un lot », 放入批次 900 个, for the first and the last; "moved 80 each to another lot", « déplacé 80 unités vers un autre lot », 转入其他批次 80 个, for a move; for one code, "put 900 each into a lot, counted in neither", « mis 900 unités dans un lot, ni en entrée ni en sortie », 放入批次 900 个，不计入收入和发出 (ADR-094, U1). |
| Opening stock / Returned / A sample / Other / Found in a count | Stock d’ouverture / Retourné / Un échantillon / Autre / Trouvé lors d’un comptage | 期初库存 / 退回 / 样品 / 其他 / 盘盈 | A receipt with no order's answer to Why is there no order?, and its detail after the reason, Received: returned, Reçu : retourné, 收货：退回. The same words in lower case are a receipt's From end when no partner is named: opening stock, customer, other. Found in a count opens Count it in… and is no receipt (ADR-094, R11, R12, D3). Chinese says 退回 here and 退货 for a Return's reason. |
| Shipment voided | Expédition annulée | 发货已作废 | A voided shipment's goods back, the detail of a correction no one chooses, in lower case after its reason, Corrected: shipment voided, Corrigé : expédition annulée, 调整：发货已作废; Shipment's and Voided's words above (#647). |
| Adjustment | Ajustement | 调整 | A movement's reason inside a sentence, as are the four below: "An adjustment needs a note saying what was found". Movements, its export and the Activity log name the reason as the Received row does (136a). |
| Transfer | Transfert | 移库 | |
| Destination location | Emplacement de destination | 目标地点 | Where a movement's stock goes, in a refusal: a transfer needs a source and a destination location. Its pair is From, 来源地点, under Shipping (#837). |
| Into | Vers | 入库至 (the field) / 入库地点 (in a sentence) | Where a receipt goes, said in a sentence: choose where it goes and how much came (#837). |
| Consumption | Consommation | 消耗 | What a run used. |
| Sample | Échantillon | 样品 | |
| Unit of measure | Unité de mesure | 计量单位 | |
| Discontinue / Discontinued | Abandonner / Abandonné | 停用 / 已停用 | An item no longer offered or used. |
| Retire / Retired | Retirer / Retiré | 归档 / 已归档 | A partner, location, list or tax code kept for the records that name it. Not 停用, which is Discontinue's. |
| In use | En usage | 使用中 | The opposite of retired. |

### Count sheets

A place counted line by line and submitted once (ADR-101). Counting, To
review, Submitted and Cancelled are a sheet's four statuses.

| English | Français (Canada) | 简体中文 | Notes |
| --- | --- | --- | --- |
| Count sheet / Count sheets | Feuille de comptage / Feuilles de comptage | 盘点单 | The record, and Inventory's third tab. 盘点单, never 盘点表: the application's records are all 单, as 借出单 and 拣货单 are, and 盘点表 is the paper people fill in (ADR-101, W1a). |
| New count sheet… / Start counting | Nouvelle feuille de comptage… / Commencer le comptage | 新建盘点单… / 开始盘点 | |
| Place to count | Emplacement à compter | 盘点地点 | |
| Count this place… | Compter cet emplacement… | 盘点这个地点… | In a place's row Actions on Stock: New count sheet, its place filled in (ADR-101, R15). |
| Counting / To review / Submitted / Cancelled | Comptage en cours / À vérifier / Soumise / Annulée | 盘点中 / 待复核 / 已提交 / 已取消 | 复核 is the pick list's word for a second person's look. The list's Open filter, both of the first two, is En cours / 未完成. |
| Book | Quantité théorique | 账面数量 | What the records say, never shown while counting. |
| Counted / Difference | Quantité comptée / Écart | 实盘数量 / 差异 | |
| Matches / Over / Short / Not counted | Conforme / Excédent / Manquant / Non compté | 相符 / 盘盈 / 盘亏 / 未盘点 | A line's result. 盘盈 is the word Found already has. Not counted is never zero. |
| Finish counting / Count again… / Submit count | Terminer le comptage / Recompter… / Soumettre le comptage | 完成盘点 / 重新盘点… / 提交盘点 | |
| Moved since listed | Stock modifié depuis la liste | 列出后有变动 | |
| {counted} of {lines} counted | {counted} lignes comptées sur {lines} | 已盘 {counted} / {lines} 行 | |
| Accuracy | Exactitude | 准确率 | Lines that match out of lines counted. |
| Counted by / Submitted by | Compté par / Soumis par | 盘点人 / 提交人 | |
| A count sheet is submitted by someone who did not count it | Une feuille de comptage est soumise par quelqu’un qui ne l’a pas comptée | 盘点单由没有参加盘点的人提交 | The organization's choice, on its Stock tab under Count sheets, off by default: while on, whoever counted a line is refused at Submit (ADR-101, R19). |
| First count | Premier comptage | 第一次盘点 | The count a line had when Count again first sent it back, kept beside the one that stands (ADR-101, R18). |
| Tolerance (%) / Past the tolerance | Tolérance (%) / Hors tolérance | 容差（%） / 超过容差 | How far a count may be off its book, in percent of the book, before it is counted again once; the organization's choice, empty by default (ADR-101, R18). |
| Add a line / Add a line: something else is here… | Ajouter une ligne / Ajouter une ligne : il y a autre chose ici… | 加一行 / 加一行：这里还有别的货… | While Counting, stock found that the sheet does not list, an item and one of its lots, its book zero (ADR-101, R17). A new lot stays Count it in… |
| Print / Download PDF, on a count sheet | Imprimer / Télécharger le PDF | 打印 / 下载 PDF | The paper to count on before Submit, never with the book; the record after it. On it the title is the record's own name, 盘点单, not 盘点表 (ADR-101, R14). |
| Why / Change why… / Save why | Motif / Changer le motif… / Enregistrer le motif | 原因 / 更改原因… / 保存原因 | At review, what a difference is corrected as: Correct the count's own Why and its five reasons, Miscount or Found until someone chooses (ADR-101, R16). |

### Reorder points

| English | Français (Canada) | 简体中文 | Notes |
| --- | --- | --- | --- |
| Reorder point | Point de commande | 库存下限 | An item's level below which it is low (ADR-085). Inventory's Reorder tab lists them (ADR-093). Chinese says the word inventory software uses, a pair with 最高库存, not 再订货点, the English word for word (ADR-091). |
| Reorder | Réapprovisionner | 补货 | Inventory's tab for what is low, named for what is done there (ADR-093); once Reorder points. |
| Low stock | Stock bas | 库存不足 | Home's tile, Reorder's filter it opens, which holds the out too, and the bell's notice (ADR-091). |
| Low stock · 8 codes / Expiring soon · 4 lots | Stock bas · 8 codes / Expire bientôt · 4 lots | 库存不足 · 8 个编码 / 即将过期 · 4 个批次 | A quick filter's count with what it counts, after a dot (108a, #609): codes on Stock by item and on Reorder, lots at each place on the Lot view, items on Items, "Low stock · 2 items" / « Stock bas · 2 articles » / 库存不足 · 2 个物品. Home's Low stock and Expiring soon tiles say it beside the figure, "8 codes", "4 lots". |
| Low / Out / Enough | Bas / Épuisé / Suffisant | 不足 / 缺货 / 充足 | Where an item stands: below its point, at zero or less, or at or above it. The filter for the low is Low stock. |
| Left | Il en reste | 预计剩余 | Usable + coming − still needed: what the point is compared with, one name wherever it shows, Reorder's box and Today, Stock's line, Where it stands and the export (94a). In a line: "10 left · reorder at 36", « Il en reste 10 · point de commande 36 », 预计剩余 10 · 下限 36 (#459, ADR-093). Once Position and 预计可用, and 剩 in a line; Chinese never says 预计可用, which reads as Free. |
| Usable | Utilisable | 现有可用 | Stock at locations marked available, less expired lots and what runs were issued. |
| Coming | À venir | 在途 | Confirmed purchases still to receive, and released runs' output still to come. |
| Still needed | Encore requis | 待发 | Confirmed sales still to ship. |
| Who waits · 2 orders | Qui attend · 2 commandes | 谁在等 · 2 个订单 | Reorder's control that opens a row's Where it stands, saying how many confirmed sales Still needed counts; Still needed and Held keep their names (107a). |
| In draft / Drafted | En brouillon / Brouillon fait | 草稿中 / 已下草稿 | Draft purchases and runs: shown, never counted as coming. Drafted: what is in draft leaves nothing to suggest. |
| Suggested order | Commande suggérée | 建议订货 | For a made item, 建议生产. |
| Buy / Make | Acheter / Fabriquer | 采购 / 生产 | Reorder's buttons, each with how many: Buy 30, Acheter 30, 采购 30; Make 1,000, Fabriquer 1 000, 生产 1,000 (ADR-093). On Where it stands, alone on its card, the number takes its unit: Buy 30 each, Acheter 30 unités, 采购 30 个 (#640). |
| Bought / Made | Acheté / Fabriqué | 采购 / 自制 | How an item with a point is replenished. |
| Just enough / A fixed quantity / Up to a maximum | Juste assez / Quantité fixe / Jusqu’à un maximum | 补足到库存下限 / 固定订货量 / 补到最高库存 | The three rules for how much to order. |

### Lots

| English | Français (Canada) | 简体中文 | Notes |
| --- | --- | --- | --- |
| Lot number | Numéro de lot | 批号 | As printed on the box, typed when receiving; the field of a code made here reads 批次编码 in Chinese, as Make a code for us does. |
| Lot code | Code de lot | 批次编码 | What a trace searches by: the code printed on the box, or one made here. A lot is found by its code or its supplier's lot, **Lot code or supplier's lot**, Code de lot ou lot du fournisseur, 批次编码或供应商批号 (ADR-094). |
| Supplier's lot | Lot du fournisseur | 供应商批号 | The supplier's own code for a lot, as the supplier printed it, kept beside a code made here; empty it reads Supplier's lot to add, Lot du fournisseur à ajouter, 待补供应商批号 (ADR-094, R5). |
| Make a code for us / Type one instead | Créer un code pour nous / Saisir un code plutôt | 生成批次编码 / 改为照包装填写 | A new lot's code made when the write is saved, like L-2026-11-21-1, "Made when you save", « Créé à l’enregistrement », 保存时生成; at most 20 characters of capitals, digits and hyphens, so a barcode can carry it. Copy code, Copier le code, 复制编码 (ADR-094, R2, R3). |
| Former codes / Used until / Changed by | Anciens codes / Utilisé jusqu’au / Modifié par | 原编码 / 使用至 / 修改人 | The codes a lot had before its code was corrected, newest first, each with the day it stopped being used, who changed it and Why / Pourquoi / 原因, on the lot's page (ADR-094 amended, R8). Beside the lot's title and under its code, one grey "was ASH-06O1", « anciennement ASH-06O1 », 原编码 ASH-06O1, as a movement's changed code reads (was / Recorded as, in Movements); a former code finds the lot and is never given to another lot of the item. |
| shipped as {code} | expédié sous {code} | 发货时为 {code} | A recall row for what left before its lot's code was corrected: the code on the boxes sent, in Through lot on the page, and after today's code in the export, "ASH-0601 (shipped as ASH-06O1)", « (expédié sous …) », （发货时为 …）. Not was, which names a code from before the lot's own (ADR-094 amended, E3a). |
| Expires | Date de péremption | 有效期至 | A lot's expiry, one of three choices: On a date, Not known yet, Doesn't expire (ADR-094, R8). |
| On a date / Not known yet / Doesn't expire | À une date / Pas encore connue / N’expire pas | 指定日期 / 尚不清楚 / 不过期 | Expires' three choices. Pas encore connue agrees with la date de péremption (ADR-094, R8). |
| Expiry to add / Supplier's lot to add / Details to add | Date de péremption à ajouter / Lot du fournisseur à ajouter / Détails à ajouter | 待补有效期 / 待补供应商批号 / 待补信息 | A lot's unfinished marks, wherever its expiry or supplier's lot shows, in lower case inside a line (expiry to add, date de péremption à ajouter); a lot with its expiry not known yet is usable and never expired. Details to add is the Lot view's quick filter listing the lots with either (ADR-094, R9). |
| Start tracking lots / Tracked | Commencer le suivi par lot / Suivi | 开始按批次跟踪 / 已跟踪 | An item that holds stock starts tracking lots from its page, once and for good: lot tracking is *le suivi par lot*, 按批次跟踪, never *suivi des lots*. The lot made then is noted "Stock on hand when lot tracking started", « Ce qui était en stock au début du suivi par lot », 开始按批次跟踪时的现有库存; stock that comes back from before reads "Back from before lot tracking", « Revenu d’avant le suivi par lot », 开始按批次跟踪前的库存退回 (ADR-094, R13 to R19). |
| Move to another lot | Déplacer vers un autre lot | 转入其他批次 | A lot's action: part of a lot at one place into another lot of the same item, with a note. Move changes a place and this changes a lot. Its row on Movements reads Moved to another lot, Déplacé vers un autre lot, 转入其他批次, and each of its cost lines reads Moved to lot / Moved in from lot, Passé au lot / Venu du lot, 转至批次 / 从批次转入, with Cost carried to lot and Cost from lot for a late cost that follows (ADR-094, R20, D5). |
| Through lot / Moved on to | Par le lot / Passé ensuite à | 经由批次 / 已转至 | A lot's page: the lot a recipient received it through, and the lots part of this one was moved into, with all each holds (ADR-094, R21). |
| Expiring soon | Expire bientôt | 即将过期 | Within the days the organization sets (ADR-060): Inventory's filter and Home's tile. |
| Expired | Périmé | 已过期 | A lot past its expiry: Inventory's filter, Périmés, and Home's « 1 lot périmé ». A licence is *expirée*. |
| Recall | Rappel | 召回 | |

### Licences

| English | Français (Canada) | 简体中文 | Notes |
| --- | --- | --- | --- |
| Current | En vigueur | 有效 | |
| Not yet in force | Pas encore en vigueur | 尚未生效 | |
| Expired | Expirée | 已过期 | |
| Licences expiring | Licences qui expirent | 即将到期的许可证 | Within 60 days of its Valid until day, or past it: Licences' filter and Home's tile, which keeps the kind's name, since the lots' tile is Expiring soon (ADR-091). |
| Withdrawn | Retirée | 已撤销 | |
| Override | Dérogation | 例外批准 | Releasing a run despite the licence policy, with a reason (ADR-050). |

### Recipes and runs

| English | Français (Canada) | 简体中文 | Notes |
| --- | --- | --- | --- |
| Active / Archived | Active / Archivée | 已启用 / 已归档 | A recipe in use, and one it replaced. |
| Planned | Planifié | 已计划 | A run before it is released. |
| In progress | En cours | 进行中 | A released run: its status, Production's filter and Home's tile (ADR-091). |
| Finished | Terminé | 已完成 | A closed run. |
| Pick components from | Prélever les composants dans | 物料取自 (the field) / 取料地点 (in a sentence) | Where a run's components were picked from, said in a sentence: the extra is taken from the same place the rest came from, 原取料地点 (#837). |

### Invoices and returns

| English | Français (Canada) | 简体中文 | Notes |
| --- | --- | --- | --- |
| Issue / Issued | Émettre / Émise | 开具 / 已开具 | An invoice numbered and sent; it never changes. |
| To issue | À émettre | 待开具 | Invoices' filter for the drafts, and Home's tile; each row still says Draft (ADR-091). |
| Void / Voided | Annuler / Annulée | 作废 / 已作废 | An invoice reversed in full by a credit note, or a shipment that never left. |
| Credit | Créditer | 开具贷项 | Give back part of an invoice, by a credit note. |
| Uncollectable | Irrécouvrable | 无法收回 | |
| Replace | Remplacement | 换货 | An RMA's resolution: a new sale at zero. |
| Close RMA / Closed | Clore l’autorisation / Close | 关闭退货授权 / 已关闭 | |
| Authorized / Came back | Autorisés / Revenus | 已授权 / 已退回 | A sale's Returns tab's two groups, its return authorizations and the goods that came back, under one count (#671's 4; ADR-098). Came back, 已退回, is a customer's goods; Returned to supplier, 已退回供应商, a supplier return's. |
| No authorization | Aucune autorisation | 无授权 | Take a return's choice of none while an RMA is open: taken, earning no credit until linked (#671's 3). |
| Supplier return / Supplier's return number | Retour au fournisseur / Numéro de retour du fournisseur | 供应商退货 / 供应商退货编号 | Goods going back to a supplier, raised from a purchase or with none, numbered SR-000001 by its own series; and the supplier's own number for it, their RMA, added when they give one (ADR-098). Not a Return authorization, which is a customer's. Its paper, the PDF that travels with the goods, is titled Supplier return, Retour au fournisseur, 供应商退货单, the board's word for the sheet (R7). |
| To ship back / Waiting for the supplier | À renvoyer / En attente du fournisseur | 待发回 / 等供应商答复 | A supplier return's statuses `open` and `sent`, beside Closed and Cancelled: one set of words on its page and chip, Returns, To suppliers' quick filters and export, the purchase's tab, the lookup and every refusal, which says still to ship back, encore à renvoyer, 待发回 (ADR-098, R8). Never Open or Sent, waiting for the supplier, the words it had before. Home's two tiles for them put the list first: Returns to suppliers · To ship back / Retours aux fournisseurs · À renvoyer / 退给供应商 · 待发回, and Returns to suppliers · Waiting for the supplier / Retours aux fournisseurs · En attente du fournisseur / 退给供应商 · 等供应商答复; quiet, No returns to ship back / Aucun retour à renvoyer / 没有待发回的退货, and No returns waiting for a supplier / Aucun retour en attente d’un fournisseur / 没有等供应商答复的退货. Hidden until shown (ADR-098, S11a). |
| From customers / To suppliers | Des clients / Aux fournisseurs | 客户退回 / 退给供应商 | Returns' two tabs: the return authorizations, and the supplier returns; the Activity log names the second's list "Returns, To suppliers", Retours, Aux fournisseurs, 退货，退给供应商 (ADR-098, R8). |
| Ship back / Undo ship back | Renvoyer / Annuler le renvoi | 发回 / 撤回发回 | A supplier return's goods leaving stock, each lot from its shelves, and the same recorded by mistake taken back, each lot on the shelf it left (ADR-098). Not Send back, which a return authorization's field already says for a customer. |
| Ship back needs the supplier's return number | Renvoyer exige le numéro de retour du fournisseur | 发回前要先有供应商退货编号 | The organization's choice, on its Stock tab under Shipping beside Ship needs a pick list, off by default: while on, Ship back refuses a return with no supplier's return number, where off it is one amber line (ADR-098, 10a). |
| Returned to supplier | Retourné au fournisseur | 已退回供应商 | Movements' reason for goods a ship back took out, beside Returned, a customer's goods back (ADR-098). Its undo reads Corrected: ship back undone / Corrigé : renvoi annulé / 调整：已撤回发回; a lot's trace lists it under Who received it, never in it, as Back to its supplier / Retourné à son fournisseur / 退回供应商 (R8). |
| Cost back with stock that returned | Coût revenu avec le stock retourné | 随退回库存返还的成本 | A lot's cost history: a late cost's part that came back with stock, from a return, a voided shipment or a ship back undone, an amount coming in; the pair of Cost of stock already gone (ADR-098, S1a). |
| Collected by | Pris en charge par | 取货人 | Who took a supplier return's goods away, the name on the signed paper (ADR-098). The paper's signing block under it asks Name in print, Nom en lettres moulées, 姓名（正楷）. |
| Damaged / Wrong item / Too many delivered / Expired or quality / Recalled by the supplier / Other | Endommagé / Mauvais article / Livré en trop / Périmé ou défaut de qualité / Rappelé par le fournisseur / Autre | 损坏 / 发错货 / 多发货 / 过期或质量问题 / 供应商召回 / 其他 | Why a supplier return's line goes back, the six of ADR-098's A4, on its paper as its Reason, Motif, 原因 (R7). Damaged is a correction's word above, 损坏, where the board drew 破损. |
| Credit / Replace / Nothing | Crédit / Remplacement / Rien | 退款 / 换货 / 不处理 | What a supplier return's line asks of the supplier, and what they answered (ADR-098, R5). Not an RMA's resolution, whose Credit is a credit note we issue. |
| Credit note / Refund / Taken off their invoice | Note de crédit / Remboursement / Déduit de leur facture | 贷项通知单 / 直接退款 / 从其发票扣除 | How a supplier's credit came, for a supplier return's lines that say Credit (ADR-098, 13a). A record, not payables. |
| Returns to suppliers / Returns to the supplier | Retours aux fournisseurs / Retours au fournisseur | 退给供应商 / 退给供应商 | The supplier returns as a list: Returns, To suppliers' heading, Home's tiles and a role's access say Returns to suppliers; a purchase's tab, its one supplier's, says Returns to the supplier. The act is Return to supplier… and the document a Supplier return (ADR-098). |
| Return to supplier… | Retourner au fournisseur… | 退货给供应商… | What raises a supplier return: under a purchase's More, on a lot's page and in a Stock row's Actions; Returns' New supplier return, Nouveau retour au fournisseur, 新建供应商退货, asks for the purchase first; with none, the dialog reads Return to supplier · no purchase order, Retour au fournisseur · aucun bon de commande, 退货给供应商 · 没有采购订单 (ADR-098). Its button is Raise return, Ouvrir le retour, 开退货单. |
| Credit expected / Value that left stock, at cost / Credit expected less cost, not owed | Crédit attendu / Valeur sortie du stock, au coût / Crédit attendu moins le coût, non dû | 预计退款 / 离开库存的价值（按成本） / 预计退款减去成本（并非欠款） | A supplier return's money, before tax: the credit from each line's price, for whoever may see prices; the value its ship back took out of stock, and the first less the second, costs both, for whoever may see costs too, never money the supplier owes (ADR-098, R5; ADR-048). |
| Answer wanted | Réponse souhaitée | 希望的答复 | What a supplier return's line asks, Credit, Replace or Nothing, before the supplier's own answer is recorded (ADR-098). |
| Replacement to come | Remplacement à venir | 待收换货 | A purchase line's: what was shipped back to its supplier with Replace as the answer wanted and has not come yet, received again on the same line (ADR-098, R6). A column of the order's items, after Returned, while any is to come. Receive's refusal calls what went back shipped back to be replaced, renvoyé pour être remplacé, 发回待换. |
| Record the supplier's answer… / Save the answer / Remove the answer | Consigner la réponse du fournisseur… / Enregistrer la réponse / Retirer la réponse | 记录供应商的答复… / 保存答复 / 移除答复 | A waiting supplier return's answer, each line's and how the credit came, saved whole so the return closes; and the same recorded wrongly, taken off under More, the return waiting again (ADR-098, R5). Its message: Answer recorded. SR-000007 is closed. / Réponse consignée. SR-000007 est clos. / 答复已记录。SR-000007 已关闭。 |
| How the credit came / Expected / Why it differs | Comment le crédit est venu / Attendu / Pourquoi le montant diffère | 退款方式 / 预计 / 差额原因 | The answer's fields for the lines that say Credit, one currency at a time: a credit note, a refund or taken off their invoice; the server's figure for it; and why less or more came, a restocking fee or freight. The dialog says Less than expected / Moins que prévu / 比预计的少, and the closed return how much: CA$5.00 less / 5,00 $ CA de moins / 少 CA$5.00 (ADR-098, R5). |
| Open (a return) | En cours | 未结 | Returns' filter and an RMA's status; Home's tile puts its list first, saying they are customers' returns: Returns from customers · Open / Retours des clients · En cours / 客户退回 · 未结, quiet No open returns from customers / Aucun retour de client en cours / 没有未结的客户退回 (ADR-098, S13a; before it, Open returns, ADR-091). Orders' Open stays Ouvertes / 未完成. |
| Send back to | Renvoyer à | 退回至 (the field) / 退回场所 (in a sentence) | The Site a return authorization's goods come back to, said in a sentence about it: where the return comes back to, and no site to send it to where nothing is coming back. A Site named for its use, as Writing conventions' How it reads says (#837). |

### Lent and borrowed

Goods with another party (ADR-099). Each word was chosen against one the
application already has, so none of these is Out, Returned, Came back,
Send back or Ship out, which Reorder, Returns and Inventory use for
something else.

| English | Français (Canada) | 简体中文 | Notes |
| --- | --- | --- | --- |
| Lent and borrowed | Prêts et emprunts | 借出与借入 | The side menu's page, after Returns, with two tabs: Lent, Prêtés, 借出, and Borrowed, Empruntés, 借入. Home's two tiles read Lent and borrowed · Lent and Lent and borrowed · Borrowed (ADR-099, S16a). |
| Lent record / Borrowed record | Bon de prêt / Bon d’emprunt | 借出单 / 借入单 | The record of goods of ours with another party, numbered LN-, and of another party’s goods kept here, numbered BW-. A lent record's paper is Goods on loan, Marchandises prêtées, 借出单; a borrowed record's, which goes back with the goods, is Borrowed goods, Marchandises empruntées, 借入单. |
| Consignment record / On consignment | Bon de consignation / En consignation | 寄售单 / 寄售中 | A lent record's second kind (ADR-099, amended): every message a consignment record's screens show takes its word from the kind, so 中文 never calls one 借出单 nor says 借出 there, and English never says lend: Cancel record and Keep the record, 取消寄售单 and 保留寄售单; Edit the record, Print the paper, The name signed on the paper, 修改寄售单, 打印寄售单, 寄售单上签的名字; the items table, What is on consignment, Ce qui est en consignation, 寄售的物品; and the server's refusals on one, such as 请用“寄售…”开一张新的寄售单 where a loan's says 请用“借出…”开一张新的借出单 (the board's part ⑨). Outside a record's own screens, where a message may name records of either kind, a record is named by its number alone, CSG-000002 or LN-000012, never 寄售单 or 借出单 before it, and 单据 where no number is shown: 显示在 {name} 处的批次，CSG-000002 ／ CSG-000002 的联系人：… ／ 请先在各自的单据上取回; in English and French the lots button says on, never lent on, « sur », never « prêtés sur »; a record that does not exist is No such record, Bon introuvable, 没有这张单据 (second review 2-4, 2-15). The page's name, 借出与借入, stays, and so do the Activity log's action names, which every kind shares. goods at a store, a partner, that stay the organization's until the store reports them sold, numbered CSG-; Numbering's row Consignment records, Bons de consignation, 寄售单. On consignment, 寄售中, is its status where a loan reads Lent, and the tab of Lent and borrowed, 寄售. It is also a part of the not-usable line beside lent, en consignation (12), 寄售中 12, and Reorder's line, 18 on consignment, left out, 18 en consignation, exclus, 18 寄售在外，不算可用 (CS6a). A hand-over to a store reads Moved: on consignment in Movements, Déplacé : mis en consignation, 移库：寄售 (CS4a). A pile at a store reads On consignment on CSG-000003, En consignation sur CSG-000003, 寄售单 CSG-000003. |
| Report sold… / Store's report no. / Sales up to | Déclarer les ventes… / No de relevé du magasin / Ventes jusqu’au | 登记售出… / 对方销售清单编号 / 销售截至日 | What a store says it sold on a consignment record, the number of its own report and the last day it covers, Sales up to, never Sold through, which read as a quantity (review 53); on a loan the field reads Holder's report no., No de relevé du détenteur, 对方销售清单编号, and the Activity log names it Report no., No de relevé, 对方销售清单编号, for either kind (second review 2-9): one save makes a confirmed sale to the store and its shipment out of the store's place (ADR-099, amended, R4, CE1). The Activity log names it Reported sold, Ventes déclarées, 已登记售出, and a record's kind Loan or Consignment, Prêt or Consignation, 借出 or 寄售. A loan a partner holds is reported sold too, where the partner bought some (CQ6a); a loan your own people hold never is. |
| Lend… / Raise | Prêter… / Établir | 借出… / 开借出单 | Lend… opens the dialog, Raise saves the record: nothing moves until Hand over (ADR-099, R2). |
| Consign… / Consign / Raise | Mettre en consignation… / Mettre en consignation / Établir | 寄售… / 寄售 / 开寄售单 | Consign… opens the Lend dialog for a consignment record, titled Consign, on On consignment's list and its empty state; Raise saves the record, nothing moving until Hand over (ADR-099, amended, R2, R9). Held by is a store, a partner, required; no Why, the day Next report due, and no Raise and hand over now. |
| Sales reported / Due within 7 days | Ventes déclarées / Prévu d’ici 7 jours | 登记过的销售 / 7 天内应对账 | A consignment record's page lists each report sold, the newest first, a report whose shipment was voided greyed with undone, déclaration de ventes annulée, 已撤回登记售出 (ADR-099, amended, R9; CS9a). Due within 7 days is On consignment's quick filter beside Late, where Lent's reads Due back within 7 days. The quick filter for goods out reads With a store now, Chez un magasin en ce moment, 货在对方处, on On consignment and Out now, Sortis en ce moment, 已交出未取回, on Lent, its count not the tab's open records (review 50). Each tab's name says its open records aloud: On consignment, 2 open, En consignation, 2 en cours, 寄售，2 张未结清 (CS11a). |
| Held by | Détenu par | 持有方 | Who has the goods lent: a partner, or our own people, Our own people, Notre personnel, 本公司人员, said in a few words of who and where, Who and where, Qui et où, 谁、在哪里. |
| Expected back / Give back by | Retour prévu / À rendre le | 预计取回日 / 应归还日 | The day lent goods are due, and the day borrowed goods are. Late is the day after it, in the organization's days; En retard, 逾期. Chinese never says 到期 for either day: 到期 is a lot's expiry, which the catalogue words 有效期至 and 过期 (ADR-099). |
| Next report due | Prochain relevé prévu | 下次对账日 | A consignment record's day, in place of Expected back (ADR-099, amended, CE2): the day the store's next report of what it sold is due, late the day after it, as Expected back is. Move the day… moves it, and warns of no lot, since the day is a report's, not the goods' return (CS3a). The bell tells each record past it in a notice of its own, CSG-000001 is past its report day, CSG-000001 : en retard de relevé, CSG-000001 已过对账日, Report what the store sold, or move the day, Déclarez les ventes, ou déplacez la date, 请登记售出，或改期 (R15). Once it has passed, Report sold asks for the next one: {day} has passed. Choose the next report's day., Le {day} est passé. Choisissez la date du prochain relevé., {day} 已过。请选择下一次对账日。 (CS31a). Not 结算, too near 结清, and not 到期, a lot's expiry. |
| Sent on / Sent / Sold / Back | Remis le / Remis / Vendu / Repris | 交出日 / 交出 / 已售出 / 已取回 | On consignment's columns and its export (ADR-099, amended, R9, CE12): the day a consignment record was handed over, sortable so the goods that sat longest come first, and of each line what was handed over, what the store reported sold and what was taken back, each with its unit; Still with them follows. Sent is Hand over's figure, so French says Remis, as Remettre, and Chinese 交出. |
| Goods on consignment / As of / Confirmed by the store | Marchandises en consignation / En date du / Confirmé par le magasin | 寄售单 / 截至 / 对方确认以上数量 | A consignment record's paper (ADR-099, amended, R10, CE3): Goods on loan's, From the organization that sends the goods, Expéditeur, 发货方, where a loan's is the lender, Prêteur, 借出方; Next report due where it says Expected back, and Sent where it says Lent. Printed again once anything is sold or back, it is the store's statement: Sold beside Back, then Still with you, Encore chez vous, 仍在您处, as of the day printed, with a third block where the store confirms the figures. Its line: These goods remain the property of {organization} until sold, « … jusqu’à leur vente », 售出之前，货物仍归 {organization} 所有。 |
| The store needs {days} days left / has fewer than {days} days left | Le magasin exige {days} jours restants / a moins des {days} jours restants qu’exige le magasin | 对方要求剩余 {days} 天 / 剩余不足 {days} 天，未达对方要求 | Hand over for a consignment record, held to the store's minimum days left, not to a day back (ADR-099, amended, R3, CE9; CS3a): under Take from, a lot with fewer is not taken unless chosen by hand; chosen by hand, one amber line, Check with the store, or with whoever deals with it, before you hand it over, Vérifiez auprès du magasin, ou de la personne qui s’en occupe, avant de le remettre, 交出前请先向对方或负责对接的同事确认; each lot left out named above the proposal, Not proposed: {lot} has {left} days left, fewer than the {days} the store needs, Non proposé : {lot} a {left} jours restants, moins que les {days} qu’exige le magasin, 未建议：{lot} 剩余 {left} 天，不足对方要求的 {days} 天 (review 48). A lot's flag on the record's page is Ship's own, Fewer than {days} days left, 剩余不足 {days} 天. A lot handed over under the minimum is kept: History's hand-over line names it, {lots} under the store's {days} days, {lots} sous les {days} jours restants qu’exige le magasin, {lots} 剩余不足对方要求的 {days} 天, and the paper prints, to the store, Under your {days} days, Sous vos {days} jours restants, 不足贵方要求的 {days} 天 (CS29a). |
| Next report due moved / Report sold undone (History) | Prochain relevé prévu déplacé / Déclaration de ventes annulée | 下次对账日由…改为… / 已撤回登记售出 | A consignment record's History lines, in the words of Expected back moved and Take-back undone: a day moved at a report names the sale, lors des ventes déclarées, 登记售出 … 时, and a report whose shipment was voided names the sale and the void's reason (ADR-099, amended, CS8a, CS9a). |
| This shipment has a draft invoice. Delete it first to void the shipment. / This shipment is billed on {number}. Void the invoice first to void the shipment. | Cette expédition a un brouillon de facture. Supprimez-le d’abord pour annuler l’expédition. / Cette expédition figure sur la facture {number}. Annulez d’abord la facture pour annuler l’expédition. | 这次发货有一张发票草稿。要作废发货，请先删除草稿。/ 这次发货已开具发票 {number}。要作废发货，请先作废发票。 | A shipment's card where Void is not offered, to a person who may void, in the words of the server's own refusal, orders.void.draftInvoice and orders.void.billed (ADR-046; ADR-099, amended, CS34a). |
| Sold at the store, nothing sent | Vendu chez le magasin, rien n’a été expédié | 在对方处售出，没有发货 | The card of a reported sale's shipment, where a shipment's carrier and tracking number stand (ADR-099, amended, CS30a), Sold by the holder, nothing sent, Vendu par le détenteur, rien n’a été expédié, where a loan's holder bought it (review 19): nothing was sent, so it has none, and no packing slip; Edit shipment details and the slip are refused, This sale was reported from a consignment record, Cette vente a été déclarée sur un bon de consignation, 这笔销售来自寄售单的售出登记, a lent record's un bon de prêt, 借出单. |
| Only for a report that was wrong | Utilisez cette option seulement si les ventes déclarées étaient erronées | 仅用于登记有误的情况 | Void shipment's warning for a sale reported from a consignment record, in place of Only for a box that has not left: the report is undone on its record, Sold going down and the goods counting as still with the store, no goods moving, and the sale is cancelled, not that the order can ship again; for a loan's sale the partner's name in place of the store. Under Why, The store counted wrong, the report was typed twice, or it was typed on the wrong record, Le magasin a mal compté, le relevé a été saisi deux fois, ou sur le mauvais bon, 对方数错了、同一份清单登记了两次，或登记到了别的单上 (ADR-099, amended, R5; CS14a; review 46). |
| With {store} (consignment record {number}) | Chez {store} (bon de consignation {number}) | 在 {store} 处（寄售单 {number}） | Take a return's Put it in, Placer dans, 放入: its last choice for a sale a store reported from a consignment record still open (ADR-099, amended, CE6, CE13). The goods go back to the store's place, Sold falls and Still with them rises. Once the record is closed it is not offered, and a return sent to it is refused, "{number} is closed", « {number} est clôturé », “{number} 已结清”, saying to choose a place of ours, un de nos emplacements, 我们自己的一个地点. |
| To hand over / Lent / Partly back / Closed / Cancelled | À remettre / Prêté / Repris en partie / Clôturé / Annulé | 待交出 / 借出中 / 部分取回 / 已结清 / 已取消 | A lent record's status. A borrowed record reads Borrowed, Emprunté, 借入中, then Closed and Cancelled. Lent, 借出中, is also the part of not usable that is with a holder. |
| Raise and hand over now | Établir et remettre maintenant | 开单并立即交出 | The Lend dialog's second way to save: once its fields check, Hand over's step for the lines it holds, then one save that raises the record and hands it over, nothing kept where the hand-over is refused (ADR-099, Q4b). |
| Hand over / Received by | Remettre / Reçu par | 交出 / 接收人 | Where lots and shelves are chosen and the goods leave for the holder; Received by is the name signed on the paper, typed as signed (ADR-099, R3, E4). Never Ship or Ship out, which are an order's and Inventory's. |
| Take back / Still with them | Reprendre / Encore chez eux | 取回 / 仍在对方处 | Goods lent coming back, in parts, each Good or Damaged, Bon or Endommagé, 完好 or 损坏; what is left with the holder is lent less back less closed, worked out. Chinese says 取回, never 收回, which revokes an invitation (members.invited.revoke) and is what a credit that cannot be collected is called (ADR-099, R4). Never Returned or Came back, which are a customer's goods. |
| Value lent, at cost | Valeur prêtée, au coût | 借出货物价值（按成本） | What is still with a holder, at its pool's cost now, equipment included, which Stock value leaves out: on a lent record's page and as Lent's total, for whoever may see costs, Provisional, Provisoire, 暂估, while some of it waits for a cost (ADR-099, R14, E9). |
| Value on consignment, at cost | Valeur en consignation, au coût | 寄售货物价值（按成本） | Value lent's twin on On consignment: what is still with the stores, at its pool's cost now, as the list's total and on a record's page, for whoever may see costs, Provisional, Provisoire, 暂估, while some of it waits for a cost (ADR-099, amended, R9). |
| Close what will not come back… | Clôturer ce qui ne reviendra pas… | 结清未取回的… | Goods lost or damaged, written off at cost, or handed out as a sample, so a record is never left open; its undo brings the value back (ADR-099, R5). Chinese 结清, 丢失，核销, 损坏，核销, 已送出，作为样品. |
| Move the day… | Déplacer la date… | 改期… | Changes the day expected back, or to give back by, with a reason kept in History, and counts how often (ADR-099, R6, E8). On a consignment record it is Move the report day…, Déplacer la date du relevé…, 改对账日…, its field New day the next report is due, Nouvelle date du prochain relevé, 新的下次对账日, and History's line Next report due moved, Prochain relevé prévu déplacé, 下次对账日由…改为… (review 17). |
| Record borrowed goods… / Give back… | Enregistrer un emprunt… / Rendre… | 登记借入… / 归还… | A borrowed record, kept outside stock: Not yours, Pas à vous, 不属于您. Chinese says 归还 for goods the organization gives back, where 取回 is goods it takes back (ADR-099, R7). |
| Still here / Lost or damaged here / Owner told on | Encore chez nous / Perdu ou endommagé ici / Propriétaire avisé le | 仍在我方 / 在我方丢失或损坏 / 告知物主的日期 | A borrowed record's quantities and its one outcome besides giving back, with the day the owner was told (ADR-099, R7, E6). |
| With others / With {partner} | Chez des tiers / Chez {partner} | 在对方处 / 在 {partner} 处 | Locations' group of the places made for goods lent, and a place's name: With our own people, Chez notre personnel, 在本公司人员处 (ADR-099, R1). |
| Take it back first | Reprenez-le d’abord | 先取回 | A row at a holder's place has no Actions but this: only its record moves the goods (ADR-099, S5a). |
| Free now | Libre maintenant | 当前可分配 | Beside each item when lending: what is free when the record is raised, never kept, where Free is Stock's figure (ADR-099, R2). |
| Asked for: lot {lot} | Lot demandé : {lot} | 指定批次：{lot} | The lot a lent record's line was started from, proposed first at Hand over as if chosen by hand (ADR-099, D7a, S18a). |
| {sum} of {quantity} chosen: {over} too many / {under} more to choose | {sum} sur {quantity} choisis : {over} de trop / encore {under} à choisir | 已选 {sum}，应为 {quantity}：多了 {over} / 还差 {under} | Hand over's line under lots chosen by hand that do not add up to the line, for a loan and a consignment record alike, and Report sold's by Sold (ADR-099, amended, CS32a; review 29): in the error colour with its mark, Hand over described by it; a line that adds up reads {sum} of {quantity} chosen, grey. |
| Asked for: from {place} | Demandé : depuis {place} | 指定取货地点：{place} | The place a lent record was raised from, a place's row or a lot's row in Inventory: Take from chooses it where it hands over the whole record, marked "· asked for", and it holds nothing (ADR-099, S30a). |
| Take from / hands over the most | Prendre à / remet le plus | 从哪里取货 / 可交出最多 | Hand over's place, listing only the places that hold some of the record, each with what it can hand over, the one that hands over the most first and chosen, as Ship from lists a sale's; under it, "Only places that hold these goods are listed. {count} others hold none.", « Seuls les emplacements qui contiennent ces articles sont affichés. », 这里只列出有货的存放地点 (ADR-099, S27a, S34a). |
| By hand only | À la main seulement | 仅可手动选择 | Take from's last heading: the places whose goods leave by hand alone, an expired lot, one that does not last until the day back, or a place not available, each "{item} {count}, by hand only"; never chosen for you, and choosing one opens Choose the lots by hand (ADR-099, S32a). |
| {count} on hand | {count} en stock | 现有 {count} | Lend's item list, beside each item: what is at places of our own, usable or not, never what is with others; once chosen, "{count} more on hand but not usable", « … de plus en stock, mais inutilisables », 另有 … 现有但不可用 (ADR-099, S33a). |
| Lent to them / Consigned to them / Borrowed from them | Prêtés à ce partenaire / En consignation chez ce partenaire / Empruntés à ce partenaire | 借给对方 / 寄售给对方 / 向对方借入 | A partner's page, its section Lent and borrowed: the loans Lent with it, its consignment records On consignment (ADR-099, amended, R11) and the records Borrowed from it, five of each, See all in Lent and borrowed, Tout voir dans Prêts et emprunts, 在“借出与借入”中查看全部, opening the list kept to that partner (ADR-099, S22a). |
| Held by: {partner} / From: {partner} | Détenu par : {partner} / Prêteur : {partner} | 持有方：{partner} / 出借方：{partner} | The chip of Lent and borrowed kept to one partner, on the Lent tab and on the Borrowed tab (ADR-099, S22a). |

### Money and settings

| English | Français (Canada) | 简体中文 | Notes |
| --- | --- | --- | --- |
| Base currency | Devise de base | 本位币 | What stock is valued in. |
| Exchange rate | Taux de change | 汇率 | |
| Unit cost | Coût unitaire | 单位成本 | |
| Provisional | Provisoire | 暂估 | A value that still counts stock waiting for a cost. |
| Waiting for a cost | En attente d’un coût | 等待成本 | |
| …, at the lot's average | …, au coût moyen du lot | …，按批次的平均成本 | A return that came back with no cost it shipped at and landed at its lot's unit cost, the lot having stock on hand with none waiting: its row in How its value changed ends so, "Received, at the lot's average", and Set cost may correct it; otherwise it waits (ADR-094 amended, R16). |
| Registered address | Adresse du siège | 注册地址 | The seller's address on every invoice. |
| What we do | Ce que nous faisons | 业务简介 | One line on the organization's Profile, at most 200 characters, shown on Home under the date (ADR-091). |
| Billing address | Adresse de facturation | 开票地址 | A partner's address marked Invoices go here / Les factures sont envoyées ici / 发票寄往此处; 开票地址 in every place, beside 开票. |
| Tax number | Numéro de taxe | 税号 | The organization's or a partner's number for sales tax, 税号 on every screen and on the PDF alike. The Organization page's field and the PDF name it in full, Tax registration number, Numéro d’inscription aux taxes. |
| Time zone | Fuseau horaire | 时区 | |
| Prefix | Préfixe | 前缀 | A document number's start (ADR-073). |
| Exempt | Exonéré | 免税 | A tax code that charges nothing. |
| Default sale price list | Liste de prix de vente par défaut | 默认销售价目表 | |

### Help and the welcome

| English | Français (Canada) | 简体中文 | Notes |
| --- | --- | --- | --- |
| Help | Aide | 帮助 | The button in the top bar, and the panel it opens (ADR-079). |
| Menu | Menu | 菜单 | The top bar's word under ☰ below `lg`, which opens the drawer (ADR-091). |
| Search | Rechercher | 搜索 | The top bar's word under the search's icon on a phone; the field itself is Search everything / Tout rechercher / 全局搜索. |
| Find an item, lot or order | Trouver un article, un lot ou une commande | 查找物品、批次或订单 | Movements' find box (126): it reads the top bar's lookup, and what is chosen becomes a filter and its chip; typed text alone never filters there, so it says Find, not Search. |
| Find an item or a lot | Trouver un article ou un lot | 查找物品或批次 | Stock value's find box (ADR-094 amended, R6): unlike Movements', what is typed does filter its list, by an item's names and code and by a lot's code, supplier's lot and former codes, with how many match beside it; Clear the search / Effacer la recherche / 清除搜索 ends it. |
| Close matches | Résultats proches | 相近结果 | The find box's heading over what the lookup found by likeness, for a typo, offered only when nothing matches exactly; an exact match comes alone, and a whole lot code such as MCS-001 just that lot (126's polish). The top bar's search heads its close matches the same way, each row saying its kind (#654). |
| Notifications | Notifications | 通知 | The bell, and its word under it below `lg`. |
| Account | Compte | 账户 | The top bar's word under the person's face below `lg`, which opens the account menu. |
| Guide | Guide | 指南 | A page's help: what it is for, how to work in it, what may be refused. |
| All guides | Tous les guides | 所有指南 | The list at Help's foot. |
| Learn more | En savoir plus | 了解更多 | Opens Help at the section a page points to. |
| Welcome card | Carte de bienvenue | 欢迎卡片 | A newcomer's own card on Home, for their first two weeks. |
| Your first week | Votre première semaine | 您的第一周 | The welcome's list, ticked by what the person does. |
| What you can do here | Ce que vous pouvez faire ici | 您在这里可以做什么 | One sentence per area, from the person's permissions. |
| Your access | Votre accès | 权限 | On Account: Your access at {organization} / Votre accès chez {organization} / 我在 {organization} 的权限. |
| Dismiss | Masquer | 隐藏 | Takes a card off Home: the welcome, Getting started. |
| Undo | Annuler | 撤销 | |
| New (on People) | Nouveau | 新加入 | Someone who joined in the last two weeks. |

## Words not to use

A word a translation does not use, and the word it uses instead: one the
terms above replaced, or one that reads as something else. Where says
where a row holds: Everywhere; Everywhere but, then what it leaves out;
or Only, then all it holds for. A message is named by its id, in either
package's catalogue, `licences.*` for every id under `licences.`; a
guide by its file in `client/src/help/guides/`, in the row's language,
such as `licences.md`. `scripts/i18n-rules.mjs` reads the table and
fails on each word a translation uses where its row holds.

| Language | Not | Instead | Where |
| --- | --- | --- | --- |
| 简体中文 | 产品 | 商品 for the goods sold, 物品 for any item | Everywhere but the licences' regulatory terms: `licences.*`, `permissions.productLicences.*`, `account.access.thing.licences` and `licences.md` |
| 简体中文 | 再订货点 | 库存下限 | Everywhere |
| 简体中文 | 照片 | 头像 | Only where it means a person's picture, not an item's photos: `account.*`, `people.*`, `account.md` and `people.md` |
| 简体中文 | 账单地址 | 开票地址, as Billing address says: 账单地址 sat beside 开票, one address under two names | Everywhere |
| 简体中文 | 税务登记号 | 税号, as Tax number says: the PDF said 税务登记号 where the screens say 税号, one number under two names | Everywhere |
| 简体中文 | 退出该组织 | 离开该组织: a member's own Leave is 离开, as the Account page's button says; 退出 is Sign out's word, 退出登录, where it stays right | Everywhere |
| 简体中文 | 退出组织 | 离开组织, as 退出该组织 says | Everywhere |
| 简体中文 | 预计可用 | 预计剩余, as Left says: one name for the projected figure, which 预计可用 made read as Free (94a) | Everywhere |
| 简体中文 | 库位 | 存放地点 for a place stock sits in, at any depth; 货位 for a Bin: 库位 reads as one slot on a shelf, and named a building too (#837) | Everywhere |
| 简体中文 | 站点 | 场所, as Site says: 站点 reads as a stop or a website (#837) | Everywhere |
| 简体中文 | 收回 | 取回 for lent goods taken back, 归还 for borrowed goods given back: 收回 revokes an invitation, and a credit that cannot be collected is 无法收回 (ADR-099) | Only `loans.*`, `loans.md`, `locations.holder.*` and `locations.withOthers.*` |
| 简体中文 | 到期 | 预计取回日 or 应归还日 for the day goods are due, 有效期至 or 过期 for a lot's expiry: 到期 is a lot's expiry (最早到期), so in these messages it is left to that and never says a day back (ADR-099) | Only `loans.*`, `loans.md`, `locations.holder.*` and `locations.withOthers.*` |
| 简体中文 | 盘点表 | 盘点单, the count sheet's name: 盘点表 is the paper people fill in (ADR-101, W1a) | Everywhere |

## Settled messages

A message whose whole text was decided here, so no round of review
changes it: the decide step (`scripts/i18n-decide.mjs`) keeps its text
whatever a review says, its Reason Settled; `import` refuses a
correction to it, naming it; and `scripts/i18n-rules.mjs` fails where a
catalogue's text for it differs from its row's. A message is named by
its id, in either package's catalogue, and its text is in backquotes,
exactly as the catalogue holds it. A settled message changes only with
its row here, in the same commit as its catalogue.

| Id | Language | Text | Decided in |
| --- | --- | --- | --- |
| `account.title` | 简体中文 | `我的账户` | [ADR-054's November 2026 amendment](adr/0054-languages.md#amendment-november-2026--the-translations-settled-with-no-fluent-reader-chatgpt-leads-two-checks-stand-in): the Account page's title, as its menu item and the guides name it |
| `documents.refusal.signedOut` | 简体中文 | `您尚未登录` | [ADR-054's November 2026 amendment](adr/0054-languages.md#decision--the-words-settled-here): the refused document's page, signed out |
| `invoices.skuLanguageNameWhich` | 简体中文 | `{which, select, variant {{product} 的规格 {sku}（{variation}）} other {{product}（{sku}）}}没有{language}名称，而本组织要求单据上必须有。请在物品页面的“其他语言名称”中添加。` | [ADR-054's November 2026 amendment](adr/0054-languages.md#decision--the-words-settled-here): a missing name's language, in Chinese |
| `mail.invitation.expires` | 简体中文 | `链接只能用一次，有效期到 {date}结束，{zone}。密码由您自己设置。` | [ADR-054's November 2026 amendment](adr/0054-languages.md#decision--the-words-settled-here): the invitation email's last day |

## Placeholders filled with Chinese words

A placeholder that Chinese always fills with Chinese words, the app's
own, never a word a person types. ADR-090's space stands only between
Chinese and Latin letters or digits, so a Chinese message writes none
between its words and one of these: 由{name}提供支持, 无法加载{language},
在{list}中查看全部. Where says where a row holds, as Words not to use
reads it, since one name can mean another value elsewhere: `{list}` in
an order is a price list's name, as typed. `scripts/i18n-rules.mjs`
fails on a space between Chinese and a placeholder listed here, a tag
between or not, and the decide step takes that space out of a text where
it is the text's only problem, saying so in Reason. A placeholder that a
person's or an item's name fills, in Latin letters or Chinese, is not
listed: its message keeps its writer's spacing until #573 settles it. A
guide has no placeholders; where it quotes one of these labels in bold,
`client/src/help/guides.test.ts` holds the quote to the message's
spacing.

| Placeholder | Where | What fills it | Why |
| --- | --- | --- | --- |
| `{language}` | Everywhere | A language's name: 英文, 法文 or 中文 in a sentence, or 简体中文 where Chinese failed to load | The app names a language in the reader's words, as English / French / Chinese (a name's language) above |
| `{languages}` | Everywhere | Languages' names, joined: 英文和法文 | As `{language}` |
| `{role}` | Only `roles.builtIn.note`, `invitation.organization.owner` and `invitation.organization.keep.body` | A built-in role's name: 所有者, 管理员 or 查看者 | The app translates its built-in roles, and these name only one. Elsewhere `{role}` may be a role made here, named as typed |
| `{list}` | Only `search.showAll` and `status.goToList` | A page's name: 物品, 销售订单 | A page's name is the app's own. Elsewhere `{list}` is a price list's name |
| `{tab}` | Everywhere | An item tab's name: 商品, 原材料 | A tab's name is the app's own |
| `{other}` | Only `products.empty.elsewhere` | Another item tab's name | As `{tab}` |
| `{type}` | Only `products.edit.movedTo` and `products.row.type` | An item's type: 商品, 原材料 | A type's name is the app's own |
| `{name}` | Only `brand.poweredBy` | The product's name in Chinese: 品桥 | Set for Chinese on its own, as `VITE_APP_NAME_ZH_HANS` (ADR-082); the rail's foot spaces a Latin one itself (#486) |
| `{lines}` | Only `roles.editor.*` | Permissions' names, each in “ ”, joined | The app names its permissions |
| `{line}` | Only `roles.editor.*` | A permission's name, in “ ” | As `{lines}` |
| `{area}` | Only `roles.editor.*` | An area's name in the role editor: 库存, 订单 | An area's name is the app's own |
| `{permission}` | Only `production.licence.needsOverride` and `roles.permissionRequires` | A permission's name, in “ ” | As `{lines}` |
| `{needs}` | Only `roles.permissionRequires` | Permissions' names, each in “ ”, joined | As `{lines}` |
| `{first}` | Only `settings.numbering.clash` | A document's name: 发票, 装箱单 | A document's name is the app's own |
| `{second}` | Only `settings.numbering.clash` | A document's name | As `{first}` |
| `{problem}` | Only `production.licence.*` | A sentence of the app's about the licence, ending in 。 | Chinese takes no space after 。 |
| `{row}` | Only `products.names.*` | The item or a variant, as the item's page names it: 物品, 规格 {sku} | The app names the row. A variant's ends in its code, whose space beside 的 waits for #573 |

## Writing conventions

- **Apostrophes:** use ’ (U+2019) in translations, never '. An ASCII
  apostrophe is ICU's escape character and can swallow a placeholder.
- **French (Canada):** Quebec typography, as the Office québécois de la
  langue française recommends: no space before ?, ! or ;, a no-break
  space (U+00A0) before : and inside « ». Vouvoiement throughout. This
  holds in the client's and the server's catalogues and the guides alike.
- **Simplified Chinese:** full-width punctuation (，。？：；！), never a
  half-width , ? : ; or ! beside Chinese. A space between Chinese and
  Latin letters or digits, as in 逾期 2 天, 批次 VC-0301 and 我在
  {organization} 的权限 (ADR-090), and none beside full-width punctuation,
  inside a date as the reader's calendar writes it, 2026年11月30日, and
  in a range of days, the year once, 2026年11月1日至20日,
  2026年10月25日至11月20日 (130b), or
  beside a placeholder that Placeholders filled with Chinese words lists,
  由{name}提供支持. A list joins with 、 and its last item with 和, a
  space beside a Latin name. A plural has its other branch alone, since
  Chinese has no singular form (Intl.PluralRules gives it other only):
  `{count, plural, other {# 个物品}}`. A one branch is never shown,
  whatever it says; =1, exactly one, stands only where the words for one
  differ on purpose, 请先把{items, plural, =1 {它} other {它们}}移到其他分类.
- **Ellipsis:** the single character … in every language, as the English
  uses for "Saving…", never three full stops.
- **Placeholders:** `{name}` and tags like `<link>` are kept exactly, in
  whatever position the sentence needs; `npm run i18n:check` fails
  otherwise.
- **The check:** `scripts/i18n-rules.mjs`, which `scripts/verify.sh`, CI
  and the Docs workflow run, fails on the apostrophes, the ellipsis, Quebec
  typography and the half-width punctuation beside Chinese above, in
  both packages' French and Chinese catalogues and the guides. It fails
  too on a translation the same as its English, ignoring case, spaces
  and punctuation, as "Deleted User" was in a French review, but where
  the English has no word outside its placeholders, as
  `{count} / {max}`, and for the messages its `SAME_AS_ENGLISH` lists by
  language and id, each with why: Total, Code or Lot in French, a unit's
  symbol, a paper size's name. It fails where a settled message's
  text is not its row's in Settled messages, on a space between
  Chinese and a placeholder that Placeholders filled with Chinese words
  lists, and on a message's plural branch for a category its language
  never uses, by Intl.PluralRules: one in Chinese. The decide step drops
  such a branch from a text where it, and those spaces, are the text's
  only problems, saying so in Reason. The space beside Latin letters and
  digits, and how a sentence reads, are left to whoever writes and
  reviews it.

### How it reads

The style round 1's second pass held the wording to (ADR-054's November
2026 amendment), for whoever writes or reviews a translation. It judges
how a sentence reads, never its terms: the tables above win.

- **In both languages:** polite and plain, as a careful colleague
  writes, neither stiff nor chatty. In a guide, a word in bold is the
  screen's own and a link's text names the page it opens, so both stay
  as the screen words them.
- **French:**
  - A button or a menu item is an infinitive, Enregistrer, not
    Enregistrez; a title or a column heading, a noun or an infinitive.
  - French word order, never the English's: no stacked nouns (la liste
    de prix du fournisseur, not la liste prix fournisseur), and no
    English turn of phrase translated word for word.
  - A short status says it once: Enregistré., not A été enregistré avec
    succès.
  - Vouvoiement, without a Veuillez before every request.
  - Quebec usage where it differs from France's, as the terms above are.
- **Chinese:**
  - A short status is 已 and the verb: 已保存, not 保存了 or 保存成功了.
  - No 了 after a verb with its object joined to it: 收货入库：批次
    VC-0301, not 您收货入库了批次 VC-0301. 了 where natural speech has it
    (出错了, 物品快不够了, 有了配方), never only to mark the past.
  - A list of one's own actions is the verb and its object, without 您:
    创建了订单 SO-1, not 您创建了订单 SO-1.
  - No 进行 before a verb: 审核, not 进行审核; nor 对……进行.
  - 您 where a sentence speaks to the person, not in every line.
  - A button, a title or a column heading is as short as its meaning
    allows, with no chain of 的.
  - A place named for its use is that use and 地点, a Site named for its
    use that use and 场所, each a row of the Terms: 发货地点, not
    发货存放地点, beside 拣货地点 and 生产地点; 退回场所. Everywhere else
    the whole word stands: 上级存放地点, 全部存放地点, 请选择存放地点。
  - A sentence that names the place twice may say 此处 for the place on
    the screen, or 该处 for one named earlier, in the same sentence or
    the one before, and no other light word. The light word may come
    before the whole one: 此处存有库存。请先将其库存移至另一个存放地点。
    The place a person must choose next, or move stock to, is named
    whole, and every such sentence keeps at least one whole 存放地点.
    Where the message carries the place's own name (`{name}`, `{place}`,
    `{location}`), the name stays as it is and counts as that whole
    mention: 已按 {place} 重新读取：每行数量现为从该处可以发货的数量。 A
    guide's paragraph may keep the whole word more often, since a reader
    can land in its middle from a link.
  - Beside the verb 存放, the verb is 放, so 存放 is not said twice:
    库存只能放在最末级存放地点, not 库存只能存放在最末级存放地点. Always
    放 (放在, 放有), never 放置, 存 or 保管. The one rewording #837
    made.
  - The two characters 库位 never stand together by chance, since Words
    not to use refuses them wherever they stand: 仓库位于 is written
    仓库在.

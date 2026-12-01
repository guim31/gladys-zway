# Z-Way

Les appareils Z-Wave de votre contrôleur **Z-Way** (Z-Wave.Me : RaZberry, UZB, Z-Station, Wiren Board…)
dans Gladys, en local : leurs états, leurs commandes, les appuis de vos télécommandes, vos scènes Z-Way.

**Pour ceux qui gardent leur réseau Z-Wave sur Z-Way.** Gladys pilote aussi le Z-Wave en natif, par Z-Wave
JS UI : si vous démarrez un réseau ou êtes prêt à le migrer, l'intégration native se passe de Z-Way. Cette
intégration lit Z-Way tel qu'il est, sans toucher à son réseau, à ses règles ni à ses scènes.

Développée sans le matériel : vos retours sont les bienvenus. Elle a été testée face à un vrai serveur
Z-Way 5.0.1, avec les appareils virtuels de ses applis, mais sans contrôleur Z-Wave : dites-nous comment
elle se comporte avec vos appareils sur [GitHub](https://github.com/guim31/gladys-zway/issues). Sans lien
avec Z-Wave.Me.

## Prérequis

- Un serveur Z-Way (version 3 ou plus) joignable depuis Gladys, sur son port web (8083 par défaut).
- Un utilisateur de Z-Way qui voit les appareils à reprendre dans Gladys (`admin`, ou un utilisateur à qui
  ces pièces sont attribuées), ou un jeton de l'interface de Z-Way.

## Configuration

- **Adresse de Z-Way** : l'adresse IP ou le nom du serveur Z-Way (`192.168.1.20`) ; port 8083 si aucun
  n'est indiqué. Une adresse complète comme `http://192.168.1.20:8083` fonctionne aussi.
- **Utilisateur** et **Mot de passe** : ceux de l'interface de Z-Way.
- **Jeton (facultatif)** : à la place de l'utilisateur et du mot de passe. Dans l'interface de Z-Way,
  ouvrez les réglages de votre utilisateur, rubrique des jetons, et copiez un jeton (toute la valeur
  `xxx/yyy`). Z-Way le garde alors définitivement.
- **Intervalle de rafraîchissement** : fréquence à laquelle Z-Way est interrogé sur les appareils qui ont
  changé (5 secondes par défaut). Une lecture ne demande que ce qui a changé depuis la précédente : quelques
  centaines d'octets quand rien n'a bougé.
- **Commander les serrures depuis Gladys** : désactivé par défaut. Les serrures sont alors affichées, mais
  ne s'ouvrent ni ne se verrouillent depuis Gladys, ses scènes ou un assistant vocal. Après l'avoir
  activé, cliquez sur **Mettre à jour** sur la serrure dans l'onglet Découverte.
- **Langue des noms de fonctionnalités** : les noms des fonctionnalités des nouveaux appareils et les
  messages de l'intégration.

Ouvrez ensuite l'onglet **Découverte** de l'intégration et ajoutez les appareils voulus.

## Appareils

Z-Way découpe chaque appareil Z-Wave en un élément par fonction (interrupteur, température, batterie…) :
chaque élément devient un appareil Gladys, nommé comme dans Z-Way, avec sa pièce Z-Way en indication dans
ses paramètres. Les éléments masqués dans Z-Way (« masqués définitivement ») et les types que Gladys ne sait
pas afficher sont laissés de côté.

### Interrupteurs, variateurs, volets et couleurs

- Interrupteur : **Interrupteur** (marche/arrêt). Une sirène : **Sirène**.
- Variateur : **Lumière** (marche/arrêt) et **Intensité lumineuse** (0-100 %).
- Moteur de volet ou de store : **Position** (0-100 %, 100 = ouvert) et **Volet** (ouvrir, fermer,
  arrêter).
- Contrôleur de couleur (RVB) : **Lumière** et **Couleur**.

### Capteurs

- Capteurs binaires, selon leur sonde Z-Way : **Ouverture** (porte, fenêtre), **Mouvement**, **Fuite
  d'eau**, **Fumée**, **Monoxyde de carbone**, **Sabotage** ; tout autre capteur binaire s'affiche en
  **Capteur**.
- Capteurs multiniveaux : **Température**, **Humidité**, **Éclairement**, **Indice UV**, **CO2**,
  **Pression atmosphérique**, et les compteurs électriques **Puissance**, **Énergie**, **Tension**,
  **Courant**. Un capteur d'un autre genre (sismique, accélération…) est laissé de côté.

### Thermostats, serrures et batteries

- Thermostat : **Consigne**, dans les limites données par Z-Way.
- Serrure : **Serrure** (verrouillée ou non), en lecture seule sauf si vous autorisez sa commande dans la
  configuration.
- Niveau de batterie : **Batterie** (%).

### Télécommandes et scènes

- Une télécommande ou un interrupteur mural Z-Wave : **Bouton**, qui prend la dernière commande reçue, et
  le déclencheur de scène ci-dessous. Z-Way présente une télécommande soit en un élément par bouton
  (« switchControl », créé par son appli SwitchControlGenerator), soit en un élément pour toute la
  télécommande (« sensorDiscrete », Central Scene).
- Une scène Z-Way (« toggleButton » dans Z-Way) : **Scène**, un bouton poussoir qui l'active.

## Déclencheur de scène : Bouton Z-Way appuyé

Se déclenche quand une télécommande ou un interrupteur mural Z-Wave envoie une commande. Filtres : la
télécommande, et la commande (allumé, éteint, maintien ou relâchement vers le haut ou le bas pour un
switchControl ; appui, maintien, relâchement pour une télécommande Central Scene). Variables : le nom de
l'appareil, la commande, le numéro du bouton (Central Scene, 0 sinon) et le nombre d'appuis (un double
appui donne 2).

Z-Way ne signale que les changements : la même commande deux fois de suite (allumé, puis encore allumé)
ne déclenche qu'une fois. L'activation d'une scène Z-Way ne change rien de ce que Z-Way signale : elle ne
déclenche pas non plus.

## Action de scène : Activer une scène Z-Way

Active une scène de Z-Way par son nom (casse et espaces ignorés), même non ajoutée à Gladys. Le nom
accepte les variables de scène. Gladys affiche en rouge la raison d'un échec (aucune scène de ce nom, Z-Way
injoignable).

## Widget : Z-Way

Décomptes sur les appareils ajoutés à Gladys : appareils, appareils en échec (Z-Way les marque ainsi
quand ils ne répondent plus), piles faibles (20 % ou moins), portes et fenêtres ouvertes. Ses réglages
masquent les décomptes et ajoutent jusqu'à quatre boutons qui activent des scènes Z-Way (noms séparés par
des virgules), chacun demandant une confirmation.

## Tester la connexion

L'action **Tester la connexion** relit Z-Way et indique combien d'appareils il a trouvés pour Gladys et
combien de scènes Z-Way, ou pourquoi elle a échoué.

## Dépannage

- **Z-Way ne répond pas** : vérifiez l'adresse et le port (8083), et que Gladys atteint ce réseau.
- **Z-Way a refusé l'utilisateur, le mot de passe ou le jeton** : vérifiez-les dans l'interface de Z-Way.
  Après un mot de passe refusé, l'intégration attend une minute avant de réessayer.
- **Un appareil manque** : Z-Way le masque à cet utilisateur, ou Gladys n'a pas de type pour lui. Relancez
  une recherche dans l'onglet Découverte après un changement dans Z-Way ; les appareils ajoutés ou
  supprimés sont aussi trouvés à la lecture suivante.
- **Un appareil apparaît injoignable** : Z-Way marque l'appareil Z-Wave en échec (pas de réponse à sa
  dernière requête) ; il revient seul quand l'appareil répond de nouveau.
- Plus de détails dans les journaux de l'intégration avec `LOG_LEVEL=debug`.

## Limites

- Z-Way ne pousse rien : l'intégration le lit à l'intervalle choisi, un changement s'affiche donc dans ce
  délai (une commande de Gladys est relue après 1,5 seconde environ).
- Z-Way ne signale que les changements, et l'intégration voit le dernier état à chaque lecture : la même
  commande d'une télécommande deux fois de suite ne compte qu'une fois, et de plusieurs appuis entre deux
  lectures seul le dernier déclenche. Un intervalle de rafraîchissement court aide.
- Un volet ne signale pas son mouvement : Gladys reçoit sa position, pas « en ouverture » ou « en
  fermeture ».
- Les modes des thermostats Z-Way, les modes d'économie d'énergie, la température de couleur et les autres
  sondes ne sont pas encore lus.
- Z-Way sur le réseau local seulement : l'accès à distance de Z-Wave.Me (find.z-wave.me) n'est pas utilisé.

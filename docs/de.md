# Z-Way

Die Z-Wave-Geräte deines **Z-Way**-Controllers (Z-Wave.Me: RaZberry, UZB, Z-Station, Wiren Board…) in
Gladys, lokal: ihre Zustände, ihre Befehle, die Tastendrücke deiner Fernbedienungen, deine Z-Way-Szenen.

**Für alle, die ihr Z-Wave-Netz auf Z-Way behalten.** Gladys steuert Z-Wave auch nativ, über Z-Wave JS UI:
Wenn du ein Netz neu aufbaust oder es umziehen willst, braucht die native Integration kein Z-Way. Diese
Integration liest Z-Way so, wie es ist, ohne sein Netz, seine Regeln oder seine Szenen anzufassen.

Ohne die Hardware entwickelt: Rückmeldungen willkommen. Getestet wurde sie mit einem echten Z-Way-5.0.1-Server
und den virtuellen Geräten seiner Apps getestet, aber ohne Z-Wave-Controller: Sag uns auf
[GitHub](https://github.com/guim31/gladys-zway/issues), wie sie sich mit deinen Geräten verhält. Nicht mit
Z-Wave.Me verbunden.

## Voraussetzungen

- Ein Z-Way-Server (Version 3 oder neuer), von Gladys aus erreichbar, auf seinem Webport (standardmäßig
  8083).
- Ein Z-Way-Benutzer, der die Geräte für Gladys sieht (`admin` oder ein Benutzer mit diesen Räumen), oder
  ein Token aus der Z-Way-Oberfläche.

## Konfiguration

- **Adresse von Z-Way**: die IP-Adresse oder der Name des Z-Way-Servers (`192.168.1.20`); Port 8083, wenn
  keiner angegeben ist. Eine vollständige Adresse wie `http://192.168.1.20:8083` geht auch.
- **Benutzer** und **Passwort**: die der Z-Way-Oberfläche.
- **Token (optional)**: statt Benutzer und Passwort. Öffne in der Z-Way-Oberfläche die Einstellungen
  deines Benutzers, Abschnitt Tokens, und kopiere ein Token (den ganzen Wert `xxx/yyy`). Z-Way behält es
  dann dauerhaft.
- **Aktualisierungsintervall**: wie oft Z-Way nach den geänderten Geräten gefragt wird (standardmäßig
  5 Sekunden). Eine Abfrage holt nur, was sich seit der vorigen geändert hat: ein paar hundert Bytes, wenn
  sich nichts bewegt hat.
- **Türschlösser von Gladys aus steuern**: standardmäßig aus. Türschlösser werden dann angezeigt, lassen
  sich aber nicht von Gladys, ihren Szenen oder einem Sprachassistenten öffnen oder verriegeln. Klicke
  nach dem Einschalten im Tab Entdeckung beim Schloss auf **Aktualisieren**.
- **Sprache der Funktionsnamen**: die Namen der Funktionen neuer Geräte und die Meldungen der Integration.

Öffne dann den Tab **Entdeckung** der Integration und füge die gewünschten Geräte hinzu.

## Geräte

Z-Way teilt jedes Z-Wave-Gerät in ein Element pro Funktion (Schalter, Temperatur, Batterie…): Jedes
Element wird ein Gladys-Gerät, benannt wie in Z-Way, mit seinem Z-Way-Raum als Hinweis in den Parametern.
In Z-Way ausgeblendete Elemente („dauerhaft ausgeblendet“) und Typen, die Gladys nicht anzeigen kann,
werden ausgelassen.

### Schalter, Dimmer, Rollläden und Farben

- Schalter: **Schalter** (ein/aus). Eine Sirene: **Sirene**.
- Dimmer: **Licht** (ein/aus) und **Helligkeit** (0–100 %).
- Rollladen- oder Jalousiemotor: **Position** (0–100 %, 100 = offen) und **Rollladen** (öffnen,
  schließen, stoppen).
- Farbcontroller (RGB): **Licht** und **Farbe**.

### Sensoren

- Binäre Sensoren, nach ihrer Z-Way-Sonde: **Öffnung** (Tür, Fenster), **Bewegung**, **Wasserleck**,
  **Rauch**, **Kohlenmonoxid**, **Sabotage**; jeder andere binäre Sensor erscheint als **Sensor**.
- Mehrstufige Sensoren: **Temperatur**, **Luftfeuchtigkeit**, **Beleuchtungsstärke**, **UV-Index**,
  **CO2**, **Luftdruck**, und die Stromzähler **Leistung**, **Energie**, **Spannung**, **Strom**. Ein
  Sensor anderer Art (seismisch, Beschleunigung…) wird ausgelassen.

### Thermostate, Türschlösser und Batterien

- Thermostat: **Solltemperatur**, in den Grenzen, die Z-Way angibt.
- Türschloss: **Schloss** (verriegelt oder nicht), nur lesbar, außer du erlaubst die Steuerung in der
  Konfiguration.
- Batteriestand: **Batterie** (%).

### Fernbedienungen und Szenen

- Eine Z-Wave-Fernbedienung oder ein Wandschalter: **Taste**, die den zuletzt empfangenen Befehl
  übernimmt, und der Szenenauslöser unten. Z-Way zeigt eine Fernbedienung entweder als ein Element pro
  Taste („switchControl“, von seiner App SwitchControlGenerator angelegt) oder als ein Element für die
  ganze Fernbedienung („sensorDiscrete“, Central Scene).
- Eine Z-Way-Szene („toggleButton“ in Z-Way): **Szene**, ein Taster, der sie aktiviert.

## Szenenauslöser: Z-Way-Taste gedrückt

Löst aus, wenn eine Z-Wave-Fernbedienung oder ein Wandschalter einen Befehl sendet. Filter: die
Fernbedienung und der Befehl (ein, aus, nach oben oder unten halten oder loslassen bei einem
switchControl; Druck, Halten, Loslassen bei einer Central-Scene-Fernbedienung). Variablen: der
Gerätename, der Befehl, die Tastennummer (Central Scene, sonst 0) und die Anzahl der Drücke (ein
Doppeldruck ergibt 2).

Z-Way meldet nur Änderungen: Derselbe Befehl zweimal hintereinander (ein, dann wieder ein) löst einmal
aus. Das Aktivieren einer Z-Way-Szene ändert nichts, was Z-Way meldet: Es löst also auch nicht aus.

## Szenenaktion: Z-Way-Szene aktivieren

Aktiviert eine Z-Way-Szene über ihren Namen (Groß- und Kleinschreibung und Leerzeichen egal), auch eine,
die nicht zu Gladys hinzugefügt ist. Der Name nimmt Szenenvariablen an. Gladys zeigt den Grund eines
Fehlers rot an (keine Szene mit diesem Namen, Z-Way nicht erreichbar).

## Widget: Z-Way

Zählungen über die zu Gladys hinzugefügten Geräte: Geräte, ausgefallene Geräte (Z-Way markiert sie so,
wenn sie nicht mehr antworten), schwache Batterien (20 % oder weniger), offene Türen und Fenster. Seine
Einstellungen blenden die Zählungen aus und fügen bis zu vier Tasten hinzu, die Z-Way-Szenen aktivieren
(Namen durch Kommas getrennt), jede mit einer Bestätigung.

## Verbindung testen

Die Aktion **Verbindung testen** liest Z-Way neu und sagt, wie viele Geräte es für Gladys gefunden hat und
wie viele Z-Way-Szenen, oder warum es fehlgeschlagen ist.

## Fehlerbehebung

- **Z-Way antwortet nicht**: Prüfe Adresse und Port (8083) und ob Gladys dieses Netz erreicht.
- **Z-Way hat den Benutzer, das Passwort oder das Token abgelehnt**: Prüfe sie in der Z-Way-Oberfläche.
  Nach einem abgelehnten Passwort wartet die Integration eine Minute, bevor sie es erneut versucht.
- **Ein Gerät fehlt**: Z-Way blendet es für diesen Benutzer aus, oder Gladys hat keinen Typ dafür. Suche
  nach einer Änderung in Z-Way im Tab Entdeckung erneut; hinzugefügte oder entfernte Geräte werden auch bei
  der nächsten Abfrage gefunden.
- **Ein Gerät erscheint nicht erreichbar**: Z-Way markiert das Z-Wave-Gerät als ausgefallen (keine Antwort
  auf seine letzte Anfrage); es kommt von selbst zurück, sobald das Gerät wieder antwortet.
- Mehr Details in den Protokollen der Integration mit `LOG_LEVEL=debug`.

## Grenzen

- Z-Way schickt nichts von sich aus: Die Integration liest es im gewählten Intervall, eine Änderung
  erscheint also innerhalb dieser Zeit (ein Befehl von Gladys wird nach etwa 1,5 Sekunden zurückgelesen).
- Z-Way meldet nur Änderungen, und die Integration sieht bei jeder Abfrage den letzten Zustand: Derselbe
  Befehl einer Fernbedienung zweimal hintereinander zählt einmal, und von mehreren Drücken zwischen zwei
  Abfragen löst nur der letzte aus. Ein kurzes Aktualisierungsintervall hilft.
- Ein Rollladen meldet seine Bewegung nicht: Gladys bekommt seine Position, nicht „öffnet“ oder
  „schließt“.
- Thermostatmodi von Z-Way, Energiesparmodi, Farbtemperatur und andere Sonden werden noch nicht gelesen.
- Nur Z-Way im lokalen Netz: Der Fernzugriff von Z-Wave.Me (find.z-wave.me) wird nicht genutzt.

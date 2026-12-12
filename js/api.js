/*
 * Schlanker Client für die öffentliche Wargaming-API von WoT Blitz.
 * Doku: https://developers.wargaming.net/reference/all/wotb/
 */
(function (root) {
  "use strict";

  var REALMS = {
    eu: { label: "Europa (EU)", host: "https://api.wotblitz.eu" },
    com: { label: "Nordamerika (NA)", host: "https://api.wotblitz.com" },
    asia: { label: "Asien", host: "https://api.wotblitz.asia" }
  };

  var ERROR_TEXT = {
    INVALID_APPLICATION_ID: "Die Verbindung zu Wargaming ist gerade gestört (Application-ID ungültig).",
    APPLICATION_IS_BLOCKED: "Die Application-ID wurde von Wargaming gesperrt.",
    INVALID_IP_ADDRESS: "Die Application-ID ist auf andere IP-Adressen beschränkt. Lege bei Wargaming eine ID vom Typ „Browser“ an.",
    REQUEST_LIMIT_EXCEEDED: "Zu viele Anfragen. Bitte kurz warten.",
    SOURCE_NOT_AVAILABLE: "Die Wargaming-API ist gerade nicht erreichbar.",
    NOT_ENOUGH_SEARCH_LENGTH: "Der Spielername ist zu kurz (mindestens 3 Zeichen).",
    ACCOUNT_ID_LIST_LIMIT_EXCEEDED: "Zu viele Konten in einer Anfrage."
  };

  function WgApi(appId, realm) {
    this.appId = appId;
    this.realm = REALMS[realm] ? realm : "eu";
  }

  WgApi.prototype.call = function (path, params) {
    var url = new URL(REALMS[this.realm].host + "/wotb/" + path + "/");
    url.searchParams.set("application_id", this.appId);
    url.searchParams.set("language", "de");
    Object.keys(params || {}).forEach(function (k) { url.searchParams.set(k, params[k]); });
    return fetch(url.toString()).then(function (res) {
      if (!res.ok) throw new Error("HTTP " + res.status + " von der Wargaming-API.");
      return res.json();
    }).then(function (json) {
      if (json.status !== "ok") {
        var msg = json.error && json.error.message;
        throw new Error(ERROR_TEXT[msg] || ("Wargaming-API-Fehler: " + (msg || "unbekannt")));
      }
      return json.data;
    });
  };

  /** Sucht einen Spieler per exaktem Namen. */
  WgApi.prototype.findPlayer = function (nickname) {
    return this.call("account/list", { search: nickname, type: "exact", limit: 1 }).then(function (list) {
      if (!list || !list.length) throw new Error("Spieler „" + nickname + "“ wurde auf diesem Server nicht gefunden.");
      return list[0];
    });
  };

  WgApi.prototype.playerInfo = function (accountId) {
    return this.call("account/info", {
      account_id: accountId,
      fields: "nickname,created_at,last_battle_time,statistics.all,statistics.rating",
      extra: "statistics.rating"
    }).then(function (data) { return data[accountId]; });
  };

  WgApi.prototype.tankStats = function (accountId) {
    return this.call("tanks/stats", {
      account_id: accountId,
      fields: "tank_id,last_battle_time,battle_life_time,mark_of_mastery,all"
    }).then(function (data) { return data[accountId] || []; });
  };

  /** Meisterschaftsabzeichen und andere Auszeichnungen (Anzahl je Abzeichen). */
  WgApi.prototype.achievements = function (accountId) {
    return this.call("account/achievements", {
      account_id: accountId,
      fields: "achievements"
    }).then(function (data) { return (data[accountId] && data[accountId].achievements) || {}; });
  };

  /** Lädt Panzerinfos (Name, Stufe, HP) für bis zu 100 IDs pro Anfrage. */
  WgApi.prototype.vehicles = function (tankIds) {
    var self = this;
    var chunks = [];
    for (var i = 0; i < tankIds.length; i += 100) chunks.push(tankIds.slice(i, i + 100));
    return Promise.all(chunks.map(function (ids) {
      return self.call("encyclopedia/vehicles", {
        tank_id: ids.join(","),
        fields: "tank_id,name,tier,type,nation,is_premium,images.preview,default_profile.hp"
      });
    })).then(function (parts) {
      var out = {};
      parts.forEach(function (data) {
        Object.keys(data || {}).forEach(function (id) {
          var v = data[id];
          if (!v) return;
          out[id] = {
            name: v.name,
            tier: v.tier,
            type: v.type,
            nation: v.nation,
            premium: v.is_premium,
            image: v.images && v.images.preview,
            hp: v.default_profile && v.default_profile.hp
          };
        });
      });
      return out;
    });
  };

  root.WgApi = WgApi;
  root.WG_REALMS = REALMS;
})(this);

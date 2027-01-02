// Pont entre l'appli web et iOS, lancé avant la page avec le suivi enregistré (voir WebViewController.swift).
// Même forme que localStorage pour js/store.js, plus le partage, l'alerte de repos, l'écran allumé et iCloud.
((saved, nuage) => {
  const send = (message) => window.webkit.messageHandlers.muscle.postMessage(message);
  const failed = () => window.dispatchEvent(new Event("muscle-stockage"));
  window.muscleNative = {
    getItem: (key) => saved[key] ?? null,
    setItem(key, texte) {
      saved[key] = texte;
      send({ action: "enregistrer", cle: key, texte }).catch(failed);
    },
    removeItem(key) {
      delete saved[key];
      send({ action: "effacer", cle: key }).catch(failed);
    },
    share: (nom, texte) => send({ action: "partager", nom, texte }),
    awake: (oui) => send({ action: "eveil", oui }).catch(() => { /* l'écran s'éteint comme d'habitude */ }),
    // text : dernier suivi reçu d'iCloud, ou null. Les suivants arrivent par l'événement « muscle-nuage ».
    cloud: { text: nuage, write: (texte) => send({ action: "nuage", texte }).catch(() => { /* renvoyé au prochain changement */ }) },
    rest: (fin) => send({ action: "repos", fin }).catch(() => { /* sans alerte, le chrono marche quand même */ }),
  };
})

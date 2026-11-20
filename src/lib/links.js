// Lien de création d'une clé d'API gratuite. Ouvert seulement sur un clic de
// la personne (nouvel onglet) : aucune requête automatique. Les paramètres utm
// ne contiennent ni identifiant ni donnée de navigation.

/** @param {string} siteOrigin */
export function freeKeyUrl(siteOrigin) {
  return `${siteOrigin}/espace/cles?utm_source=extension&utm_medium=browser&utm_campaign=extension-cle`;
}

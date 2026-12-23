/* Blackstart CRM : redessiner une page sans perdre ce qu'on est en train de taper.
 *
 * Une page se redessine quand des données arrivent (serveur, autre membre de l'équipe) ou quand on touche un filtre.
 * window.bsSaisie(el, html) affiche html dans el :
 * - page identique : rien ne bouge ;
 * - page différente : ce qui était tapé ou choisi, le champ actif et le curseur sont remis en place.
 * Un champ est reconnu par son nom (name) et son formulaire (data-form) ; un champ sans nom n'est pas suivi.
 */
(function () {
  'use strict';
  if (window.bsSaisie) return;

  function champs(el) {
    return Array.prototype.slice.call(el.querySelectorAll('input[name]:not([type=checkbox]):not([type=radio]):not([type=file]),select[name],textarea[name]'));
  }
  function cle(c) { return ((c.form && c.form.getAttribute('data-form')) || '') + ':' + c.name; }
  // Ce que la page affichait dans ce champ avant toute frappe.
  function depart(c) {
    if (!c.options) return c.defaultValue;
    var o = Array.prototype.filter.call(c.options, function (x) { return x.defaultSelected; })[0] || c.options[0];
    return o ? o.value : '';
  }
  function accepte(c, v) { return !c.options || Array.prototype.some.call(c.options, function (o) { return o.value === v; }); }

  window.bsSaisie = function (el, html) {
    var deja = el.__bsSaisie;
    if (deja && deja.html === html && deja.tete === el.firstChild) return;
    var tape = {}, actif = null;
    champs(el).forEach(function (c) {
      if (c.value !== depart(c)) tape[cle(c)] = c.value;
      if (c === document.activeElement) actif = { cle: cle(c), debut: c.selectionStart, fin: c.selectionEnd };
    });
    el.innerHTML = html;
    el.__bsSaisie = { html: html, tete: el.firstChild };
    champs(el).forEach(function (c) {
      var k = cle(c);
      if (k in tape && accepte(c, tape[k])) c.value = tape[k];
      if (!actif || actif.cle !== k) return;
      c.focus({ preventScroll: true });
      try { c.setSelectionRange(actif.debut, actif.fin); } catch (e) { /* nombre ou liste : pas de curseur */ }
    });
  };
})();

import { describe, it, expect } from 'vitest';
import { loadConfig } from '../src/config.js';
import { diffCells, listApplications } from '../src/sheet-row.js';

const cfg = loadConfig('config', 'tests/fixtures/perso-test.yaml');
// 15 colonnes de config/sheet.yaml : postedAt, sentAt, siteLabel, title, contract, company, 5 manuelles, url, shortTitle, status, salary
const line = (company: string, title: string, url: string, status: string) =>
  ['17/11/2026', '28/11/2026', 'WTTJ', title, 'CDI', company, '', '', '', '', '', url, 'Lead', status, '60K'].map((v) => `"${v}"`).join(',');
const csv = [
  '﻿' + cfg.sheet.columns.map((c) => `"${c.header}"`).join(','),
  line('Worklife', 'Senior Backend Engineer', 'https://x/1', 'Envoyée'),
  ',,,,,,,,,,,,,,',
  line('Patrowl', 'Lead Developer (H/F)', 'https://x/2', 'Envoyée'),
].join('\r\n');

describe('listApplications', () => {
  it('numéros de ligne exacts malgré une ligne vide', () => expect(listApplications(csv, cfg).map((a) => a.row)).toEqual([2, 4]));
  it('champs utiles', () =>
    expect(listApplications(csv, cfg)[1]).toEqual({ row: 4, company: 'Patrowl', title: 'Lead Developer (H/F)', shortTitle: 'Lead', siteLabel: 'WTTJ', url: 'https://x/2', status: 'Envoyée' }));
});

describe('diffCells', () => {
  const after = csv.replace(/"Envoyée","60K"$/, '"Entretien","60K"');
  it('seule la cellule Statut de la ligne 4 a changé', () => expect(diffCells(csv, after)).toEqual([{ cell: 'N4', before: 'Envoyée', after: 'Entretien' }]));
  it('aucun changement', () => expect(diffCells(csv, csv)).toEqual([]));
  it('cellule ajoutée dans une ligne vide', () => {
    const typed = csv.replace(',,,,,,,,,,,,,,', ',,,,,,,,,,,,,Entretien,');
    expect(diffCells(csv, typed)).toEqual([{ cell: 'N3', before: '', after: 'Entretien' }]);
  });
});

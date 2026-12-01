import React from 'react';
import { ThemeProvider } from 'styled-components';
import i18n from 'i18n';
import type { ResolvedCv } from 'core/resolve';
import { CvPrintStyles } from 'styling/cv-print-styles';
import { themes } from 'styling/theme';
import TwoColumns from 'templates/TwoColumns';
import type { SectionTitles } from 'templates/sectionTitles';


interface CvDocumentProps {
  cv: ResolvedCv;
}

/** Renders a resolved CV with its theme, template and section titles in the CV language. */
export default function CvDocument({ cv }: CvDocumentProps) {
  const t = i18n.getFixedT(cv.lang);
  const titles: SectionTitles = {
    experience: t('sections.experience'),
    education: t('sections.education'),
    skill: t('sections.skill'),
    softSkill: t('sections.softSkill'),
    language: t('sections.language'),
    hobby: t('sections.hobby'),
    reference: t('sections.reference'),
    contact: t('sections.contact'),
  };

  // 'two-columns' is the only template so far.
  const Template = TwoColumns;

  return (
    <ThemeProvider theme={themes[cv.theme]}>
      <CvPrintStyles />
      <Template cv={cv} titles={titles} />
    </ThemeProvider>
  );
}

import React, { useEffect, useRef } from 'react';
import { ThemeProvider } from 'styled-components';
import i18n from 'i18n';
import type { ResolvedCv } from 'core/resolve';
import { CvPrintStyles } from 'styling/cv-print-styles';
import { themes } from 'styling/theme';
import Modern from 'templates/Modern';
import OneColumn from 'templates/OneColumn';
import TwoColumns from 'templates/TwoColumns';
import usePageOverflow from 'templates/usePageOverflow';
import type { SectionTitles } from 'templates/sectionTitles';

const TEMPLATES = { 'two-columns': TwoColumns, 'one-column': OneColumn, modern: Modern } as const;

interface CvDocumentProps {
  cv: ResolvedCv;
  /** Called when the content starts or stops exceeding one A4 page. */
  onOverflowChange?: (overflows: boolean) => void;
}

/** Renders a resolved CV with its theme, template and section titles in the CV language. */
export default function CvDocument({ cv, onOverflowChange }: CvDocumentProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const overflows = usePageOverflow(containerRef, cv);
  useEffect(() => {
    onOverflowChange?.(overflows);
  }, [overflows, onOverflowChange]);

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

  const Template = TEMPLATES[cv.template];

  return (
    <ThemeProvider theme={themes[cv.theme]}>
      <CvPrintStyles />
      <Template cv={cv} titles={titles} containerRef={containerRef} />
    </ThemeProvider>
  );
}

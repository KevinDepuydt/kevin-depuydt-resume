import React, { type Ref } from 'react';
import type { EntryKind, Lang } from 'core/model';
import type { ResolvedCv, ResolvedItem, ResolvedSection } from 'core/resolve';
import { visibleTextFields } from 'core/visibleText';
import { listField, textField } from 'helpers/fields';
import {
  ContactLine,
  Context,
  Dates,
  Description,
  Header,
  Identity,
  InlineList,
  Introduction,
  Item,
  ItemHeader,
  Meta,
  Page,
  Section,
  SkillList,
  Title,
} from 'templates/Modern.styled';
import type { SectionTitles } from 'templates/sectionTitles';
import usePhotoUrl from 'templates/usePhotoUrl';


interface ModernProps {
  cv: ResolvedCv;
  titles: SectionTitles;
  containerRef?: Ref<HTMLDivElement>;
}

/** Kinds whose items are short labels printed on one wrapping line. */
const INLINE_KINDS: EntryKind[] = ['softSkill', 'language', 'hobby'];

const joinFilled = (parts: string[], separator = ' · '): string => parts.filter(Boolean).join(separator);

function Experience({ item: resolved, lang }: { item: ResolvedItem; lang: Lang }) {
  const item = { ...resolved, text: visibleTextFields('experience', resolved.text) };
  const description = textField(item, 'description');
  const context = textField(item, 'context');
  const details = listField(item, 'details');
  const technologies = textField(item, 'technologies');
  return (
    <Item>
      <ItemHeader>
        <h3>{joinFilled([textField(item, 'title'), item.facts.company ?? ''], ' — ')}</h3>
        <Dates>{joinFilled([textField(item, 'type'), textField(item, 'location'), textField(item, 'date')])}</Dates>
      </ItemHeader>
      {technologies && <Meta><strong>{lang === 'fr' ? 'Technologies :' : 'Technologies:'}</strong> {technologies}</Meta>}
      {description ? (
        <Description>{description}</Description>
      ) : (
        <>
          {context && <Context>{context}</Context>}
          {details.length > 0 && (
            <ul>
              {details.map((detail, index) => <li key={index}>{detail}</li>)}
            </ul>
          )}
        </>
      )}
    </Item>
  );
}

function Education({ item }: { item: ResolvedItem }) {
  return (
    <Item>
      <ItemHeader>
        <h3>{joinFilled([textField(item, 'diploma'), textField(item, 'diplomaDetails')], ', ')}</h3>
        <Dates>{textField(item, 'date')}</Dates>
      </ItemHeader>
      <Meta>{joinFilled([item.facts.school ?? '', textField(item, 'location')])}</Meta>
    </Item>
  );
}

/** A skill label "Group: a, b" prints its group name in bold. */
function SkillLabel({ label }: { label: string }) {
  const colon = label.indexOf(':');
  if (colon === -1) return <>{label}</>;
  return <><strong>{label.slice(0, colon).trim()}</strong> : {label.slice(colon + 1).trim()}</>;
}

function SectionBody({ section, lang }: { section: ResolvedSection; lang: Lang }) {
  switch (section.kind) {
    case 'experience':
      return <>{section.items.map((item, index) => <Experience key={index} item={item} lang={lang} />)}</>;
    case 'education':
      return <>{section.items.map((item, index) => <Education key={index} item={item} />)}</>;
    case 'reference':
      return (
        <SkillList>
          {section.items.map((item, index) => (
            <li key={index}>
              <strong>{item.facts.name}</strong> — {joinFilled([textField(item, 'job'), item.facts.contact ?? ''], ' — ')}
            </li>
          ))}
        </SkillList>
      );
    default:
      if (INLINE_KINDS.includes(section.kind)) {
        return (
          <InlineList>
            {section.items.map((item, index) => <li key={index}>{textField(item, 'label')}</li>)}
          </InlineList>
        );
      }
      return (
        <SkillList>
          {section.items.map((item, index) => <li key={index}><SkillLabel label={textField(item, 'label')} /></li>)}
        </SkillList>
      );
  }
}

/**
 * Single-column template with a designed look, built for applicant tracking systems: text in
 * reading order (sections follow `cv.sections`), standard headings, real list markup, no table,
 * no icon carrying meaning and nothing hidden.
 */
export default function Modern({ cv, titles, containerRef }: ModernProps) {
  const photoUrl = usePhotoUrl(cv.showPhoto ? cv.photo : undefined);
  const { email, phone, linkedin, github } = cv.contact;
  const linkedinText = linkedin && !linkedin.includes('linkedin.com') ? `linkedin.com${linkedin}` : linkedin;
  const githubText = github && !github.includes('github.com') ? `github.com${github}` : github;

  return (
    <Page ref={containerRef}>
      <Header>
        <Identity>
          <h1>{cv.name}</h1>
          <Title>{cv.headline.title}</Title>
          <ContactLine>{joinFilled([email, phone, linkedinText, githubText])}</ContactLine>
        </Identity>
        {photoUrl && <img src={photoUrl} alt="" />}
      </Header>
      {cv.headline.introduction && <Introduction>{cv.headline.introduction}</Introduction>}
      {cv.sections
        .filter((section) => section.items.length > 0)
        .map((section, index) => (
          <Section key={`${section.kind}-${index}`}>
            <h2>{titles[section.kind]}</h2>
            <SectionBody section={section} lang={cv.lang} />
          </Section>
        ))}
    </Page>
  );
}

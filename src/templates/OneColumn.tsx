import React, { useEffect, useState, type Ref } from 'react';
import type { ResolvedCv, ResolvedItem, ResolvedSection } from 'core/resolve';
import { visibleTextFields } from 'core/visibleText';
import { listField, textField } from 'helpers/fields';
import { Header, Page, Subtle } from 'templates/OneColumn.styled';
import type { SectionTitles } from 'templates/sectionTitles';


interface OneColumnProps {
  cv: ResolvedCv;
  titles: SectionTitles;
  containerRef?: Ref<HTMLDivElement>;
}

function usePhotoUrl(photo?: Blob): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!photo) {
      setUrl(undefined);
      return undefined;
    }
    const objectUrl = URL.createObjectURL(photo);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [photo]);
  return url;
}

function Experience({ item: resolved }: { item: ResolvedItem }) {
  const item = { ...resolved, text: visibleTextFields('experience', resolved.text) };
  const description = textField(item, 'description');
  const context = textField(item, 'context');
  const details = listField(item, 'details');
  return (
    <article>
      <p><strong>{textField(item, 'title')} — {item.facts.company}</strong></p>
      <Subtle>{[textField(item, 'date'), textField(item, 'type'), textField(item, 'location')].join(' | ')}</Subtle>
      <Subtle>{textField(item, 'technologies')}</Subtle>
      {description ? (
        <p>{description}</p>
      ) : (
        <>
          {context && <p>{context}</p>}
          <ul>
            {details.map((detail, index) => <li key={index}>{detail}</li>)}
          </ul>
        </>
      )}
    </article>
  );
}

function EducationItem({ item }: { item: ResolvedItem }) {
  return (
    <article>
      <p><strong>{textField(item, 'diploma')}, {textField(item, 'diplomaDetails')}</strong></p>
      <Subtle>{[textField(item, 'date'), item.facts.school, textField(item, 'location')].join(' | ')}</Subtle>
    </article>
  );
}

function SectionBody({ section }: { section: ResolvedSection }) {
  switch (section.kind) {
    case 'experience':
      return <>{section.items.map((item, index) => <Experience key={index} item={item} />)}</>;
    case 'education':
      return <>{section.items.map((item, index) => <EducationItem key={index} item={item} />)}</>;
    case 'reference':
      return (
        <ul>
          {section.items.map((item, index) => (
            <li key={index}>{item.facts.name} — {textField(item, 'job')} — {item.facts.contact}</li>
          ))}
        </ul>
      );
    default:
      return (
        <ul>
          {section.items.map((item, index) => <li key={index}>{textField(item, 'label')}</li>)}
        </ul>
      );
  }
}

/** Single-column, plain-markup template that parses well in applicant tracking systems. */
export default function OneColumn({ cv, titles, containerRef }: OneColumnProps) {
  const photoUrl = usePhotoUrl(cv.showPhoto ? cv.photo : undefined);
  const { email, phone, linkedin, github } = cv.contact;
  const contactLine = [email, phone, linkedin, github].filter(Boolean).join(' · ');

  return (
    <Page ref={containerRef}>
      <Header>
        {photoUrl && <img src={photoUrl} alt="" />}
        <h1>{cv.name}</h1>
        <p>{cv.headline.title}</p>
        <p>{contactLine}</p>
      </Header>
      <p>{cv.headline.introduction}</p>
      {cv.sections.map((section, index) => (
        <section key={`${section.kind}-${index}`}>
          <h2>{titles[section.kind]}</h2>
          <SectionBody section={section} />
        </section>
      ))}
    </Page>
  );
}

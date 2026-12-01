import React, { type ReactNode, type Ref } from 'react';
import type { EntryKind } from 'core/model';
import type { ResolvedCv, ResolvedSection } from 'core/resolve';
import Contact from 'components/contact/Contact';
import Education from 'components/education/Education';
import Hobbies from 'components/hobbies/Hobbies';
import Languages from 'components/languages/Languages';
import ProfessionalExperiences from 'components/professional-experiences/ProfessionalExperiences';
import ProfessionalProfile from 'components/professional-profile/ProfessionalProfile';
import ProfileImage from 'components/profile-image/ProfileImage';
import ProfileInformations from 'components/profile-informations/ProfileInformations';
import References from 'components/references/References';
import Skills from 'components/skills/Skills';
import SoftSkills from 'components/soft-skills/SoftSkills';
import type { SectionProps } from 'components/common/section';
import { MainContainer, LeftContainer, RightContainer } from 'templates/TwoColumns.styled';
import type { SectionTitles } from 'templates/sectionTitles';


const SECTION_COMPONENTS: Record<EntryKind, (props: SectionProps) => ReactNode> = {
  skill: Skills,
  softSkill: SoftSkills,
  language: Languages,
  hobby: Hobbies,
  experience: ProfessionalExperiences,
  education: Education,
  reference: References,
};

const LEFT_KINDS: EntryKind[] = ['skill', 'softSkill', 'language', 'hobby'];

interface TwoColumnsProps {
  cv: ResolvedCv;
  titles: SectionTitles;
  containerRef?: Ref<HTMLDivElement>;
}

export default function TwoColumns({ cv, titles, containerRef }: TwoColumnsProps) {
  const renderSection = (section: ResolvedSection, index: number) => {
    const Section = SECTION_COMPONENTS[section.kind];
    return <Section key={`${section.kind}-${index}`} title={titles[section.kind]} items={section.items} />;
  };
  const left = cv.sections.filter((s) => LEFT_KINDS.includes(s.kind));
  const right = cv.sections.filter((s) => !LEFT_KINDS.includes(s.kind));

  return (
    <MainContainer ref={containerRef}>
      <LeftContainer>
        <ProfileImage photo={cv.showPhoto ? cv.photo : undefined} />
        <Contact title={titles.contact} contact={cv.contact} />
        {left.map(renderSection)}
      </LeftContainer>
      <RightContainer>
        <ProfileInformations name={cv.name} title={cv.headline.title} />
        <ProfessionalProfile introduction={cv.headline.introduction} />
        {right.map(renderSection)}
      </RightContainer>
    </MainContainer>
  );
}

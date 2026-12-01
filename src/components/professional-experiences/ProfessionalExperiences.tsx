import React from 'react';
import { useTranslation } from 'react-i18next';
import { Container } from 'components/common/containers.styled';
import { SectionHeader } from 'components/common/headers.styled';
import { List, ListItem } from 'components/common/lists.styled';
import {
  Item,
  ItemGroup,
  ItemTitle,
  ItemContext,
  ItemDescription,
  ItemTechnologies,
  ItemSecondaryText,
} from 'components/professional-experiences/ProfessionalExperiences.styled';


interface ExperienceItem {
  show: boolean;
  title: string;
  company: string;
  date: string;
  type: string;
  location: string;
  technologies: string;
  description?: string;
  context?: string;
  details: string[];
}

export default function ProfessionalExperiences() {
  const { t } = useTranslation();
  const items = (t('professional.experiences.list', { returnObjects: true }) as unknown as ExperienceItem[] | undefined) ?? [];
  return (
    <Container>
      <SectionHeader>{t('professional.experiences.title')}</SectionHeader>
      {items.filter((item) => !!item.show).map((item, index) => (
        <Item key={`professional-experiences-item-${index}`}>
          <ItemGroup>
            <ItemTitle>{item.title} - {item.company}</ItemTitle>
          </ItemGroup>
          <ItemGroup>
            <ItemSecondaryText>{item.date}</ItemSecondaryText> | <ItemSecondaryText>{item.type}</ItemSecondaryText> | <ItemSecondaryText>{item.location}</ItemSecondaryText>
          </ItemGroup>
          <ItemGroup>
            <ItemTechnologies>{item.technologies}</ItemTechnologies>
          </ItemGroup>
          {item.description ? (
            <ItemGroup>
              <ItemDescription>{item.description}</ItemDescription>
            </ItemGroup>
          ) : (
            <>
              {item.context && (
                <ItemGroup>
                  <ItemContext>
                    {item.context}
                  </ItemContext>
                </ItemGroup>
              )}
              <ItemGroup>
                <List>
                  {item.details.map((detailsItem, detailsItemIndex) => (
                    <ListItem key={`professional-experiences-item-${index}-details-${detailsItemIndex}`}>
                      {detailsItem}
                    </ListItem>
                  ))}
                </List>
              </ItemGroup>
            </>
          )}
        </Item>
      ))}
    </Container>
  );
}

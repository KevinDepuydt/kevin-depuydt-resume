import React from 'react';
import { Container } from 'components/common/containers.styled';
import { SectionHeader } from 'components/common/headers.styled';
import { List, ListItem } from 'components/common/lists.styled';
import type { SectionProps } from 'components/common/section';
import {
  Item,
  ItemGroup,
  ItemTitle,
  ItemContext,
  ItemDescription,
  ItemTechnologies,
  ItemSecondaryText,
} from 'components/professional-experiences/ProfessionalExperiences.styled';
import { visibleTextFields } from 'core/visibleText';
import { listField, textField } from 'helpers/fields';


export default function ProfessionalExperiences({ title, items }: SectionProps) {
  return (
    <Container>
      <SectionHeader>{title}</SectionHeader>
      {items.map((resolved, index) => {
        const item = { ...resolved, text: visibleTextFields('experience', resolved.text) };
        const description = textField(item, 'description');
        const context = textField(item, 'context');
        return (
          <Item key={`professional-experiences-item-${index}`}>
            <ItemGroup>
              <ItemTitle>{textField(item, 'title')} - {item.facts.company}</ItemTitle>
            </ItemGroup>
            <ItemGroup>
              <ItemSecondaryText>{textField(item, 'date')}</ItemSecondaryText> | <ItemSecondaryText>{textField(item, 'type')}</ItemSecondaryText> | <ItemSecondaryText>{textField(item, 'location')}</ItemSecondaryText>
            </ItemGroup>
            <ItemGroup>
              <ItemTechnologies>{textField(item, 'technologies')}</ItemTechnologies>
            </ItemGroup>
            {description ? (
              <ItemGroup>
                <ItemDescription>{description}</ItemDescription>
              </ItemGroup>
            ) : (
              <>
                {context && (
                  <ItemGroup>
                    <ItemContext>
                      {context}
                    </ItemContext>
                  </ItemGroup>
                )}
                <ItemGroup>
                  <List>
                    {listField(item, 'details').map((detailsItem, detailsItemIndex) => (
                      <ListItem key={`professional-experiences-item-${index}-details-${detailsItemIndex}`}>
                        {detailsItem}
                      </ListItem>
                    ))}
                  </List>
                </ItemGroup>
              </>
            )}
          </Item>
        );
      })}
    </Container>
  );
}

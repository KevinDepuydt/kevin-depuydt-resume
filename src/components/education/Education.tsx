import React from 'react';
import { Container } from 'components/common/containers.styled';
import { SectionHeader } from 'components/common/headers.styled';
import type { SectionProps } from 'components/common/section';
import {
  Item,
  ItemGroup,
  ItemDate,
  ItemDiploma,
  ItemSchool,
  ItemLocation, ItemDiplomaDetails
} from 'components/education/Education.styled';
import { textField } from 'helpers/fields';


export default function Education({ title, items }: SectionProps) {
  return (
    <Container>
      <SectionHeader>{title}</SectionHeader>
      {items.map((item, index) => (
        <Item key={`education-item-${index}`}>
          <ItemGroup>
            <ItemDiploma>{textField(item, 'diploma')}</ItemDiploma>, <ItemDiplomaDetails>{textField(item, 'diplomaDetails')}</ItemDiplomaDetails>
          </ItemGroup>
          <ItemGroup>
            <ItemDate>{textField(item, 'date')}</ItemDate> | <ItemSchool>{item.facts.school}</ItemSchool> | <ItemLocation>{textField(item, 'location')}</ItemLocation>
          </ItemGroup>
        </Item>
      ))}
    </Container>
  );
}

import React from 'react';
import { Container } from 'components/common/containers.styled';
import { SectionHeader } from 'components/common/headers.styled';
import type { SectionProps } from 'components/common/section';
import {
  ItemsContainer,
  Item,
  ItemGroup,
  ItemName,
  ItemJob,
  ItemContact
} from 'components/references/References.styled';
import { textField } from 'helpers/fields';


export default function References({ title, items }: SectionProps) {
  return (
    <Container>
      <SectionHeader>{title}</SectionHeader>
      <ItemsContainer>
        {items.map((item, index) => (
          <Item key={`references-item-${index}`}>
            <ItemGroup>
              <ItemName>{item.facts.name}</ItemName>
            </ItemGroup>
            <ItemGroup>
              <ItemJob>{textField(item, 'job')}</ItemJob>
            </ItemGroup>
            <ItemGroup>
              <ItemContact>{item.facts.contact}</ItemContact>
            </ItemGroup>
          </Item>
        ))}
      </ItemsContainer>
    </Container>
  );
}

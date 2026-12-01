import React from 'react';
import { Container } from 'components/common/containers.styled';
import { SectionHeader } from 'components/common/headers.styled';
import { List, ListItem } from 'components/common/lists.styled';
import type { SectionProps } from 'components/common/section';
import { textField } from 'helpers/fields';


export default function SoftSkills({ title, items }: SectionProps) {
  return (
    <Container>
      <SectionHeader>{title}</SectionHeader>
      <List>
        {items.map((item, index) => (
          <ListItem key={`soft-skills-item-${index}`}>
            {textField(item, 'label')}
          </ListItem>
        ))}
      </List>
    </Container>
  );
}

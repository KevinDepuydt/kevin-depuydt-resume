import React from 'react';
import type { Contact as ContactInfo } from 'core/model';
import { Container } from 'components/common/containers.styled';
import { MaterialIcon } from 'components/common/icons.styled';
import { SectionHeader } from 'components/common/headers.styled';
import { ContactList, ContactListItem } from 'components/contact/Contact.styled';

import GithubIconSvg from 'assets/github-icon.svg?react';
import LinkedinIconSvg from 'assets/linkedin-icon.svg?react';


interface ContactProps {
  title: string;
  contact: ContactInfo;
}

export default function Contact({ title, contact }: ContactProps) {
  const items = [
    { icon: <MaterialIcon>mail</MaterialIcon>, text: contact.email },
    { icon: <MaterialIcon>phone</MaterialIcon>, text: contact.phone },
    { icon: <LinkedinIconSvg />, text: contact.linkedin },
    { icon: <GithubIconSvg />, text: contact.github },
  ];

  return (
    <Container>
      <SectionHeader $primary>{title}</SectionHeader>
      <ContactList>
        {items.map(({ icon, text }, index) => (
          <ContactListItem key={`contact-item-${index}`}>
            {icon}
            <span>{text}</span>
          </ContactListItem>
        ))}
      </ContactList>
    </Container>
  );
}

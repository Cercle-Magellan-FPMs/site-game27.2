import type { Language } from '../lib/i18n';
type Pair = { fr: string; en: string };
export type PageContent = { title: Pair; intro: Pair; blocks: { title: Pair; text: Pair }[] };
const p = (fr: string, en: string): Pair => ({ fr, en });
export const pages: Record<string, PageContent> = {
  'a-propos': {
    title: p('Le jeu nous rassemble.', 'Gaming brings us together.'),
    intro: p(
      'Le GAME, c’est la LAN party annuelle du Cercle Magellan, à Mons.',
      'GAME is Cercle Magellan’s annual LAN party in Mons.',
    ),
    blocks: [
      {
        title: p('Ouvert à tous', 'Everyone is welcome'),
        text: p(
          'Étudiants ou non, joueurs compétitifs ou occasionnels : tout le monde est le bienvenu. Apportez votre matériel pour partager un week-end de jeu sur place.',
          'Students and non-students, competitive and casual players: everyone is welcome. Bring your setup for a weekend of gaming together.',
        ),
      },
      {
        title: p('Le Cercle Magellan', 'Cercle Magellan'),
        text: p(
          'Le cercle informatique de la Faculté Polytechnique de Mons rassemble les étudiants passionnés d’informatique. Le GAME est organisé par ses bénévoles.',
          'The computing society of the Faculté Polytechnique de Mons brings together students with a passion for computing. Its volunteers organise GAME.',
        ),
      },
    ],
  },
  activites: {
    title: p('Jouer, tout simplement.', 'Just play.'),
    intro: p(
      'En dehors des tournois, le GAME laisse aussi la place aux parties improvisées.',
      'Beyond tournaments, GAME makes room for spontaneous gaming sessions.',
    ),
    blocks: [
      {
        title: p('Minecraft & zone libre', 'Minecraft & free play'),
        text: p(
          'Retrouvez vos amis en zone libre ou sur le serveur Minecraft du Cercle Magellan pendant le week-end. Les modalités pratiques seront précisées par l’organisation.',
          'Join friends in the free-play area or on Cercle Magellan’s Minecraft server over the weekend. Practical details will be provided by the organisers.',
        ),
      },
      {
        title: p('Consoles & animations', 'Consoles & activities'),
        text: p(
          'Un coin console et des animations sont annoncés sur le site actuel. Le programme détaillé de cette édition reste à annoncer.',
          'The current website announces a console area and activities. The detailed programme for this edition is still to be announced.',
        ),
      },
      {
        title: p('Tournoi fun', 'Fun tournament'),
        text: p(
          'Une animation non compétitive est annoncée pour le samedi. Le jeu et les modalités restent à annoncer.',
          'A casual gaming activity is announced for Saturday. The game and participation details are still to be announced.',
        ),
      },
    ],
  },
  programme: {
    title: p('Un week-end à partager.', 'A weekend to share.'),
    intro: p(
      'Du vendredi 5 mars à 18 h au dimanche 7 mars 2027 à 17 h. Tous les horaires sont en heure de Bruxelles.',
      'From Friday 5 March at 6 pm to Sunday 7 March 2027 at 5 pm. All times are Brussels local time.',
    ),
    blocks: [
      {
        title: p('Vendredi 5 mars · 18 h', 'Friday 5 March · 6 pm'),
        text: p(
          'Début du GAME 27. Les modalités d’accueil et d’installation seront annoncées.',
          'GAME 27 begins. Arrival and setup arrangements will be announced.',
        ),
      },
      {
        title: p('Samedi 6 mars', 'Saturday 6 March'),
        text: p(
          'Super Smash Bros. Ultimate et animation fun annoncés. Horaires détaillés et autres rendez-vous à confirmer.',
          'Super Smash Bros. Ultimate and a casual activity are announced. Detailed timings and other sessions are to be confirmed.',
        ),
      },
      {
        title: p('Dimanche 7 mars · 17 h', 'Sunday 7 March · 5 pm'),
        text: p(
          'Fin du GAME 27. Le calendrier précis des finales et de la remise des prix sera publié ultérieurement.',
          'GAME 27 ends. The schedule for finals and prize giving will be published later.',
        ),
      },
    ],
  },
  infos: {
    title: p('Prépare ton arrivée.', 'Get ready to join us.'),
    intro: p(
      'Le rendez-vous est fixé aux Grands Amphithéâtres de l’UMONS, à Mons.',
      'Meet us at the UMONS Grands Amphithéâtres in Mons.',
    ),
    blocks: [
      {
        title: p('Adresse', 'Address'),
        text: p(
          '8, avenue du Champ de Mars, 7000 Mons, Belgique. Du 5 mars 2027 à 18 h au 7 mars à 17 h, fuseau Europe/Brussels.',
          '8, avenue du Champ de Mars, 7000 Mons, Belgium. From 5 March 2027 at 6 pm to 7 March at 5 pm, Europe/Brussels time.',
        ),
      },
      {
        title: p('À emporter', 'What to bring'),
        text: p(
          'Apportez votre propre matériel de jeu et de quoi dormir sur place. La liste détaillée du matériel et les consignes d’installation seront précisées.',
          'Bring your own gaming equipment and what you need to sleep on site. A detailed equipment list and setup instructions will follow.',
        ),
      },
      {
        title: p('Sur place', 'On site'),
        text: p(
          'Le site actuel annonce un bar ouvert 24 h sur 24 et de la petite restauration. Les offres, tarifs et modalités de cette édition restent à préciser.',
          'The current website announces a 24-hour bar and snacks. Offers, prices and arrangements for this edition are still to be detailed.',
        ),
      },
      {
        title: p('Accessibilité & accès', 'Accessibility & access'),
        text: p(
          'Les informations de stationnement, de transport, d’accessibilité et d’accès visiteurs restent à confirmer. Pour un besoin particulier, contactez le comité.',
          'Parking, transport, accessibility and visitor access details are to be confirmed. Contact the committee about any specific requirements.',
        ),
      },
    ],
  },
  participation: {
    title: p('Ton prochain rendez-vous LAN.', 'Your next LAN weekend.'),
    intro: p(
      'Les inscriptions de cette plateforme ne sont pas encore ouvertes. Aucun compte ni paiement n’est nécessaire pour consulter le site.',
      'Registration on this platform is not open yet. You do not need an account or payment to browse the website.',
    ),
    blocks: [
      {
        title: p('Inscriptions bientôt disponibles', 'Registration coming soon'),
        text: p(
          'Les modalités d’inscription seront publiées ici après validation du comité. Les anciens formulaires ne sont pas proposés sur cette nouvelle version.',
          'Registration details will appear here after committee approval. The old forms are not linked from this new version.',
        ),
      },
      {
        title: p('Tarif à annoncer', 'Price to be announced'),
        text: p(
          'Le prix d’entrée, les modalités de paiement et les conditions de remboursement restent à déterminer. Aucun montant n’est annoncé à ce stade.',
          'The admission price, payment arrangements and refund terms are still to be decided. No price is announced at this stage.',
        ),
      },
      {
        title: p('Avec ou sans tournoi', 'With or without a tournament'),
        text: p(
          'Vous pourrez participer au GAME sans vous inscrire à un tournoi compétitif. Les limites propres aux tournois seront présentées sur leurs pages ; aucun quota global n’est imposé par la plateforme.',
          'You will be able to attend GAME without entering a competitive tournament. Tournament-specific limits will appear on their pages; the platform imposes no overall attendance quota.',
        ),
      },
    ],
  },
  partenaires: {
    title: p('Construisons le GAME ensemble.', 'Let’s build GAME together.'),
    intro: p(
      'Les partenaires confirmés du GAME 27 seront présentés ici.',
      'Confirmed GAME 27 partners will be presented here.',
    ),
    blocks: [
      {
        title: p('Partenaires de cette édition', 'Partners for this edition'),
        text: p(
          'La liste est à annoncer. Les partenaires des anciennes éditions ne sont pas présentés comme sponsors du GAME 27.',
          'The list is to be announced. Partners of past editions are not presented as GAME 27 sponsors.',
        ),
      },
      {
        title: p('Devenir partenaire', 'Become a partner'),
        text: p(
          'Pour soutenir la LAN et rencontrer la communauté, contactez le Cercle Magellan : FPMs.Magellan@umons.ac.be.',
          'To support the LAN and meet the community, contact Cercle Magellan: FPMs.Magellan@umons.ac.be.',
        ),
      },
    ],
  },
  reglements: {
    title: p('Les règles du jeu.', 'The rules of the game.'),
    intro: p(
      'Les règlements seront publiés après leur validation par les organisateurs.',
      'Rules will be published once approved by the organisers.',
    ),
    blocks: [
      {
        title: p('Règlement général · à annoncer', 'General rules · to be announced'),
        text: p(
          'Les conditions de participation, règles de vie, conditions d’accès et dispositions relatives aux mineurs restent à confirmer. Ce site ne constitue pas une acceptation de conditions non publiées.',
          'Participation terms, conduct rules, access conditions and provisions for minors are to be confirmed. This website does not constitute acceptance of unpublished terms.',
        ),
      },
      {
        title: p('Règlements des tournois', 'Tournament rules'),
        text: p(
          'Chaque tournoi disposera de son propre règlement sur sa page. Aucun règlement provisoire n’est présenté comme définitif.',
          'Each tournament will have its own rules on its page. Provisional rules are not presented as final.',
        ),
      },
    ],
  },
  contact: {
    title: p('On en parle ?', 'Let’s talk.'),
    intro: p(
      'Une question sur le GAME, un besoin particulier ou une proposition de partenariat ?',
      'A question about GAME, a specific requirement or a partnership proposal?',
    ),
    blocks: [
      {
        title: p('Contacter le comité', 'Contact the committee'),
        text: p(
          'Cercle Magellan · FPMs.Magellan@umons.ac.be. Aucun formulaire de contact ne collecte de données sur cette version du site.',
          'Cercle Magellan · FPMs.Magellan@umons.ac.be. This version of the website does not collect data through a contact form.',
        ),
      },
      {
        title: p('Discord officiel', 'Official Discord'),
        text: p(
          'Rejoignez le serveur du GAME via le lien ci-dessous, repris du site existant. Si l’invitation ne fonctionne plus, contactez le comité par email.',
          'Join the GAME server using the link below, taken from the existing website. If the invitation no longer works, contact the committee by email.',
        ),
      },
    ],
  },
  confidentialite: {
    title: p('Confidentialité.', 'Privacy.'),
    intro: p(
      'Le site public informe sur le GAME. La bêta permet à chacun de créer un compte ; la vérification de l’adresse email est obligatoire. Les inscriptions au GAME et les paiements ne sont pas activés.',
      'The public website provides GAME information. Anyone can create a beta account; email verification is required. Event registration and payments are not enabled.',
    ),
    blocks: [
      {
        title: p('Navigation', 'Browsing'),
        text: p(
          'Aucun outil publicitaire, traceur analytique ou contenu tiers intégré n’est ajouté. Les polices et images sont servies localement. Un cookie game-language conserve votre choix de langue pendant un an. Les comptes de la bêta utilisent aussi les cookies de session et de MFA sécurisés de Better Auth.',
          'No advertising tools, analytics trackers or embedded third-party content are added. Fonts and images are served locally. A game-language cookie remembers your language choice for one year. Beta accounts also use Better Auth’s secure session and MFA cookies.',
        ),
      },
      {
        title: p('Liens externes & hébergement', 'External links & hosting'),
        text: p(
          'Les liens Discord, Facebook et email ouvrent des services externes. Leurs politiques s’appliquent lors de leur utilisation. Les informations sur les journaux techniques, l’hébergeur et leur conservation doivent être complétées avant mise en production.',
          'Discord, Facebook and email links open external services. Their policies apply when you use them. Details about technical logs, the hosting provider and retention must be completed before production launch.',
        ),
      },
      {
        title: p('Contact & futures données', 'Contact & future data'),
        text: p(
          'Contact : FPMs.Magellan@umons.ac.be. La bêta collecte le nom, le prénom et l’email des comptes, ainsi que les champs de profil facultatifs renseignés. La politique complète, les durées de conservation et les procédures d’exercice des droits restent à finaliser.',
          'Contact: FPMs.Magellan@umons.ac.be. The beta collects account names and email addresses, plus optional profile fields supplied by users. The full policy, retention periods and rights request procedures remain to be finalised.',
        ),
      },
    ],
  },
};
export function getPage(slug: string, lang: Language) {
  const item = pages[slug];
  return item
    ? {
        title: item.title[lang],
        intro: item.intro[lang],
        blocks: item.blocks.map((b) => ({ title: b.title[lang], text: b.text[lang] })),
      }
    : undefined;
}

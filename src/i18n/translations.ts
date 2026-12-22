import type { Language, StarterPrompt } from '../types/chat';

export interface TranslationDictionary {
  brandName: string;
  nav: {
    welcome: string;
    chat: string;
    history: string;
    capabilities: string;
    founder: string;
    newChat: string;
    account: string;
    signIn: string;
    openMenu: string;
    closeMenu: string;
  };
  language: {
    label: string;
    english: string;
    swahili: string;
    hint: string;
  };
  welcome: {
    eyebrow: string;
    headline: string;
    subheadline: string;
    primaryCta: string;
    secondaryCta: string;
    quickInputPlaceholder: string;
    quickSend: string;
    promptsHeading: string;
    promptsSubheading: string;
    highlightsHeading: string;
    highlightsSubheading: string;
    highlights: Array<{
      index: string;
      title: string;
      description: string;
    }>;
  };
  chat: {
    emptyTitle: string;
    emptyBody: string;
    inputPlaceholder: string;
    send: string;
    stop: string;
    sendingHint: string;
    keyboardHint: string;
    copy: string;
    copied: string;
    regenerate: string;
    assistantLabel: string;
    youLabel: string;
    toggleSidebar: string;
    renameTitle: string;
    saveTitle: string;
    cancelEdit: string;
    untitledChat: string;
    thinking: string;
    connectionErrorTitle: string;
    retry: string;
  };
  media: {
    attachAriaLabel: string;
    attachTitle: string;
    removeAttachment: string;
    processingAttachment: string;
    analyzingImage: string;
    analyzingVideo: string;
    download: string;
    editAndDownload: string;
    editedBadge: string;
    savedLocallyUnavailable: string;
    composerHint: string;
    editorTitle: string;
    editorSubtitle: string;
    editorLoading: string;
    closeEditor: string;
    presetsLabel: string;
    presetOriginal: string;
    presetVivid: string;
    presetWarm: string;
    presetCool: string;
    presetBw: string;
    presetSepia: string;
    presetFade: string;
    brightnessLabel: string;
    contrastLabel: string;
    saturationLabel: string;
    blurLabel: string;
    rotateLabel: string;
    flipLabel: string;
    resetLabel: string;
    captionLabel: string;
    captionPlaceholder: string;
    posTop: string;
    posCenter: string;
    posBottom: string;
    downloadEdited: string;
    sendEditedToChat: string;
    applyingLabel: string;
  };
  history: {
    sidebarTitle: string;
    pageTitle: string;
    pageSubtitle: string;
    searchPlaceholder: string;
    emptyTitle: string;
    emptyBody: string;
    startFirstChat: string;
    noMatches: string;
    clearAll: string;
    confirmClearAll: string;
    confirmDelete: string;
    cancel: string;
    delete: string;
    rename: string;
    open: string;
    messagesCount: (count: number) => string;
    groups: {
      today: string;
      yesterday: string;
      earlier: string;
    };
    filterAll: string;
  };
  capabilities: {
    pageTitle: string;
    pageSubtitle: string;
    startChatCta: string;
    pillars: Array<{
      index: string;
      title: string;
      summary: string;
      examples: string[];
    }>;
    responsiveTitle: string;
    responsiveBody: string;
    devicePoints: Array<{
      label: string;
      detail: string;
    }>;
  };
  auth: {
    modalTitleSignIn: string;
    modalTitleAccount: string;
    tabMemberSignIn: string;
    tabMemberRegister: string;
    tabFounderSignIn: string;
    fullNameLabel: string;
    fullNamePlaceholder: string;
    emailLabel: string;
    emailPlaceholder: string;
    passwordLabel: string;
    passwordPlaceholder: string;
    founderPasscodeLabel: string;
    founderPasscodePlaceholder: string;
    founderClaimHeading: string;
    founderClaimBody: string;
    founderClaimButton: string;
    founderLoginButton: string;
    founderVerifyToggle: string;
    founderVerifySectionTitle: string;
    founderVerifyBody: string;
    signInButton: string;
    registerButton: string;
    signOutButton: string;
    saveProfileButton: string;
    profileSaved: string;
    profileSectionTitle: string;
    roleLabel: string;
    memberRoleValue: string;
    founderRoleValue: string;
    founderGreetingTitle: string;
    founderGreetingBody: string;
    memberGreetingTitle: (name: string) => string;
    openFounderDashboard: string;
    googleSignInButton: string;
    orDivider: string;
    firebaseVerifiedNote: string;
    ordinaryAccessNote: string;
    close: string;
  };
  founderDashboard: {
    eyebrow: string;
    title: string;
    subtitle: string;
    refreshButton: string;
    loading: string;
    accessDeniedTitle: string;
    accessDeniedBody: string;
    backToChat: string;
    tabs: {
      overview: string;
      users: string;
      analytics: string;
      system: string;
    };
    identitySection: string;
    nameLabel: string;
    roleLabel: string;
    projectLabel: string;
    emailLabel: string;
    overviewCards: {
      totalUsers: string;
      activeUsers: string;
      active24hSub: (n: number) => string;
      newRegistrations: string;
      new24hSub: (n: number) => string;
      totalConversations: string;
      totalMessagesSub: (n: number) => string;
    };
    usersSection: {
      title: string;
      subtitle: string;
      searchPlaceholder: string;
      filterAll: string;
      filterActive: string;
      filterSuspended: string;
      emptyTitle: string;
      emptyBody: string;
      columns: {
        user: string;
        status: string;
        language: string;
        conversations: string;
        joined: string;
        lastActive: string;
        action: string;
      };
      statusActive: string;
      statusSuspended: string;
      suspendButton: string;
      activateButton: string;
      confirmSuspend: string;
      cancel: string;
    };
    analyticsSection: {
      title: string;
      subtitle: string;
      totalRequests: string;
      successRate: string;
      errorCount: string;
      avgLatency: string;
      p95Latency: string;
      languageSplit: string;
      englishLabel: string;
      swahiliLabel: string;
      dailyBreakdownTitle: string;
      recentEventsTitle: string;
      noEvents: string;
      statusSuccess: string;
      statusError: string;
      statusAborted: string;
    };
    systemSection: {
      title: string;
      subtitle: string;
      connectionsTitle: string;
      dbStatusLabel: string;
      dbConnected: string;
      dbDisconnected: string;
      geminiStatusLabel: string;
      aiKeyReady: string;
      aiKeyMissing: string;
      firebaseStatusLabel: string;
      firebaseConnected: string;
      firebaseNotConfigured: string;
      firebaseAuthLabel: string;
      firebaseAuthSignedIn: (email: string) => string;
      firebaseAuthMissing: string;
      connectGoogleButton: string;
      firestorePermissionsTitle: string;
      firestoreRealCountNote: string;
      testAiButton: string;
      testingAi: string;
      testAiSuccess: (ms: number, model: string) => string;
      settingsTitle: string;
      allowRegistrationsLabel: string;
      allowRegistrationsHelp: string;
      maintenanceModeLabel: string;
      maintenanceModeHelp: string;
      defaultLanguageLabel: string;
      aiModelLabel: string;
      maxHistoryTurnsLabel: string;
      saveSettingsButton: string;
      settingsSaved: string;
      securityAuditTitle: string;
      blockedClaimsLabel: string;
      verificationModeLabel: string;
      modeEnvSecret: string;
      modeClaimedHash: string;
      uptimeLabel: string;
      nodeVersionLabel: string;
      noSecurityEvents: string;
      securityNote: string;
    };
  };
  pwa: {
    installButton: string;
    installShort: string;
    installAppTitle: string;
    installAppSubtitle: string;
    close: string;
    iosHeading: string;
    iosSteps: string[];
    browserHeading: string;
    browserSteps: string[];
    desktopNote: string;
    offlineTitle: string;
    offlineBody: string;
  };
  share: {
    buttonLabel: string;
    modalTitle: string;
    modalSubtitle: string;
    linkLabel: string;
    copyLink: string;
    copied: string;
    shareNative: string;
    shareText: string;
    qrLabel: string;
    qrHint: string;
    downloadQr: string;
    previewWarning: string;
    customDomainTitle: string;
    customDomainSteps: string[];
    close: string;
  };
  voice: {
    talkButton: string;
    micAriaLabel: string;
    modalTitle: string;
    modalSubtitle: string;
    statusIdle: string;
    statusConnecting: string;
    statusListening: string;
    statusSpeaking: string;
    statusMuted: string;
    statusError: string;
    voiceLabel: string;
    startSession: string;
    endSession: string;
    muteMic: string;
    unmuteMic: string;
    interrupt: string;
    retry: string;
    saveToChat: string;
    transcriptEmpty: string;
    youSaid: string;
    aiSaid: string;
    listen: string;
    stopAudio: string;
    loadingAudio: string;
    audioError: string;
    hint: string;
    close: string;
  };
  footer: {
    tagline: string;
    privacyNote: string;
  };
}

export const STARTER_PROMPTS: Record<Language, StarterPrompt[]> = {
  en: [
    {
      id: 'en-business',
      category: 'Business Writing',
      title: 'Draft a professional client proposal',
      prompt:
        'Write a clear, concise project proposal email to a new client introducing web design and digital strategy services, with a 3-week timeline.',
    },
    {
      id: 'en-translate',
      category: 'Swahili & English',
      title: 'Translate a formal announcement to Swahili',
      prompt:
        'Translate the following announcement into natural, formal Kiswahili Sanifu and explain any key phrasing choices: "Our offices will remain open on Saturday from 9:00 AM to 1:00 PM to serve registered members."',
    },
    {
      id: 'en-code',
      category: 'Technical Help',
      title: 'Explain REST API authentication clearly',
      prompt:
        'Explain how JWT and session-based authentication differ for a web application, and show a clean TypeScript example of verifying a token.',
    },
    {
      id: 'en-study',
      category: 'Research & Learning',
      title: 'Create a structured 7-day study plan',
      prompt:
        'Build a practical 7-day study schedule for learning data analysis fundamentals with 45 minutes per day, including daily exercises.',
    },
  ],
  sw: [
    {
      id: 'sw-business',
      category: 'Biashara',
      title: 'Andika barua pepe ya kitaalamu kwa mteja',
      prompt:
        'Niandikie barua pepe fupi, fasaha na ya kitaalamu ya kumjulisha mteja mpya kuhusu huduma zetu za uundaji wa tovuti na ratiba ya wiki tatu.',
    },
    {
      id: 'sw-translate',
      category: 'Tafsiri',
      title: 'Tafsiri tangazo kutoka Kiingereza kwenda Kiswahili',
      prompt:
        'Tafsiri ujumbe huu kwa Kiingereza kisha ueleze maana ya misemo muhimu: "Tunapenda kuwajulisha wateja wetu wote kuwa huduma zetu zinapatikana saa 24 mtandaoni."',
    },
    {
      id: 'sw-code',
      category: 'Teknolojia',
      title: 'Eleza namna ya kulinda akaunti za mtandaoni',
      prompt:
        'Eleza kwa lugha rahisi tofauti kati ya uthibitishaji wa hatua mbili (2FA) na nenosiri pekee, na toa hatua tano za usalama kwa biashara ndogo.',
    },
    {
      id: 'sw-study',
      category: 'Elimu',
      title: 'Panga ratiba ya kujifunza kwa siku saba',
      prompt:
        'Nisaidie kupanga ratiba ya siku 7 ya kujifunza misingi ya uhasibu wa biashara ndogo kwa kutumia dakika 45 kila siku.',
    },
  ],
};

export const TRANSLATIONS: Record<Language, TranslationDictionary> = {
  en: {
    brandName: 'ALPHANOVA AI',
    nav: {
      welcome: 'Welcome',
      chat: 'Chat',
      history: 'History',
      capabilities: 'Capabilities',
      founder: 'Founder',
      newChat: 'New Chat',
      account: 'Account',
      signIn: 'Sign In',
      openMenu: 'Open navigation and history',
      closeMenu: 'Close menu',
    },
    language: {
      label: 'Language',
      english: 'English',
      swahili: 'Kiswahili',
      hint: 'Replies adapt automatically to your chosen language.',
    },
    welcome: {
      eyebrow: 'Bilingual Intelligence · English & Kiswahili',
      headline: 'Clear answers, faster writing, and fluent thinking in two languages.',
      subheadline:
        'ALPHANOVA AI is built for clarity across English and Kiswahili. Ask questions, draft documents, write code, or switch languages seamlessly from your Android phone, tablet, or desktop.',
      primaryCta: 'Start Chatting',
      secondaryCta: 'Explore Capabilities',
      quickInputPlaceholder: 'Ask ALPHANOVA AI anything in English or Kiswahili...',
      quickSend: 'Ask now',
      promptsHeading: 'Try a prompt right away',
      promptsSubheading: 'Select any example below to open a conversation immediately.',
      highlightsHeading: 'Designed for daily focus',
      highlightsSubheading:
        'Every element is built for legible reading, fast navigation, and dependable local history.',
      highlights: [
        {
          index: '01.',
          title: 'Native Swahili & English Fluency',
          description:
            'Switch the entire interface and assistant response language between English and Kiswahili with a single tap.',
        },
        {
          index: '02.',
          title: 'Organized Conversation History',
          description:
            'Every conversation is saved locally in your browser with instant search, renaming, and date grouping.',
        },
        {
          index: '03.',
          title: 'Responsive Across Every Screen',
          description:
            'Ergonomic touch targets on Android phones, balanced drawers on tablets, and full workspace views on computers.',
        },
      ],
    },
    chat: {
      emptyTitle: 'Start a new conversation',
      emptyBody:
        'Ask a question, paste text to translate between Swahili and English, or pick one of the starter prompts below.',
      inputPlaceholder: 'Message ALPHANOVA AI...',
      send: 'Send',
      stop: 'Stop',
      sendingHint: 'Generating response...',
      keyboardHint: 'Enter to send · Shift + Enter for new line',
      copy: 'Copy',
      copied: 'Copied',
      regenerate: 'Regenerate',
      assistantLabel: 'ALPHANOVA AI',
      youLabel: 'You',
      toggleSidebar: 'Toggle chat history',
      renameTitle: 'Rename conversation',
      saveTitle: 'Save',
      cancelEdit: 'Cancel',
      untitledChat: 'New Conversation',
      thinking: 'ALPHANOVA is thinking...',
      connectionErrorTitle: 'Could not complete request',
      retry: 'Try again',
    },
    media: {
      attachAriaLabel: 'Attach image or video',
      attachTitle: 'Attach photo (JPG, PNG, WEBP) or video (MP4, MOV, WEBM)',
      removeAttachment: 'Remove attachment',
      processingAttachment: 'Preparing file...',
      analyzingImage: 'Reading your photo...',
      analyzingVideo: 'Watching and analyzing your video...',
      download: 'Download',
      editAndDownload: 'Edit & Download',
      editedBadge: 'Edited',
      savedLocallyUnavailable: 'Preview cleared after reload to save device storage',
      composerHint: 'JPG, PNG, WEBP (max 10 MB) · MP4, MOV, WEBM (max 20 MB)',
      editorTitle: 'Free Photo Editor',
      editorSubtitle: 'Instant filters, brightness, rotate, flip & text — 100% free',
      editorLoading: 'Loading photo...',
      closeEditor: 'Close editor',
      presetsLabel: 'Filters',
      presetOriginal: 'Original',
      presetVivid: 'Vivid',
      presetWarm: 'Warm',
      presetCool: 'Cool',
      presetBw: 'B&W',
      presetSepia: 'Sepia',
      presetFade: 'Fade',
      brightnessLabel: 'Brightness',
      contrastLabel: 'Contrast',
      saturationLabel: 'Saturation',
      blurLabel: 'Blur',
      rotateLabel: 'Rotate',
      flipLabel: 'Flip',
      resetLabel: 'Reset',
      captionLabel: 'Text Caption',
      captionPlaceholder: 'Add text on photo...',
      posTop: 'Top',
      posCenter: 'Center',
      posBottom: 'Bottom',
      downloadEdited: 'Download PNG',
      sendEditedToChat: 'Save to Chat',
      applyingLabel: 'Processing...',
    },
    history: {
      sidebarTitle: 'Chat History',
      pageTitle: 'Saved Conversations',
      pageSubtitle:
        'Review, search, rename, or continue any past session stored on this device.',
      searchPlaceholder: 'Search conversations...',
      emptyTitle: 'No saved conversations yet',
      emptyBody:
        'Once you start chatting with ALPHANOVA AI, your sessions will appear here for quick access.',
      startFirstChat: 'Start First Chat',
      noMatches: 'No conversations match your search.',
      clearAll: 'Clear all',
      confirmClearAll: 'Confirm clear all?',
      confirmDelete: 'Delete?',
      cancel: 'Cancel',
      delete: 'Delete',
      rename: 'Rename',
      open: 'Open chat',
      messagesCount: (count: number) => (count === 1 ? '1 message' : `${count} messages`),
      groups: {
        today: 'Today',
        yesterday: 'Yesterday',
        earlier: 'Earlier',
      },
      filterAll: 'All',
    },
    capabilities: {
      pageTitle: 'Built for Bilingual Clarity',
      pageSubtitle:
        'ALPHANOVA AI combines responsive design with fluent English and Kiswahili assistance for work, study, and technical projects.',
      startChatCta: 'Open Chat Workspace',
      pillars: [
        {
          index: '01.',
          title: 'Bilingual Writing & Translation',
          summary:
            'Draft proposals, emails, reports, and social posts in natural Kiswahili Sanifu or English without awkward phrasing.',
          examples: [
            'Formal letters and business proposals',
            'Accurate English to Swahili translation',
            'Grammar review and tone refinement',
          ],
        },
        {
          index: '02.',
          title: 'Research, Summaries & Learning',
          summary:
            'Break down long topics into clear bullet points, study guides, and practical action steps.',
          examples: [
            'Structured study plans and quizzes',
            'Plain-language explanations of complex concepts',
            'Meeting notes turned into action items',
          ],
        },
        {
          index: '03.',
          title: 'Software & Technical Problem Solving',
          summary:
            'Inspect code snippets, learn architectural patterns, and generate clean TypeScript, Python, or SQL examples.',
          examples: [
            'Step-by-step debugging explanations',
            'Clean formatted code blocks ready to copy',
            'Database and API design guidance',
          ],
        },
      ],
      responsiveTitle: 'Engineered for Phones, Tablets & Computers',
      responsiveBody:
        'Whether you open ALPHANOVA AI on an Android smartphone during a commute or on a desktop monitor at your desk, every control remains reachable and crisp.',
      devicePoints: [
        {
          label: 'Android & Mobile',
          detail: '44px minimum touch targets, compact top navigation, and keyboard-safe input bar.',
        },
        {
          label: 'Tablets',
          detail: 'Adaptive slide-over history drawer and comfortable reading measure.',
        },
        {
          label: 'Desktop',
          detail: 'Persistent sidebar history, keyboard shortcuts, and full-height chat workspace.',
        },
      ],
    },
    auth: {
      modalTitleSignIn: 'Account & Founder Access',
      modalTitleAccount: 'Your Account',
      tabMemberSignIn: 'User Sign In',
      tabMemberRegister: 'Create Account',
      tabFounderSignIn: 'Founder Sign In',
      fullNameLabel: 'Full Name',
      fullNamePlaceholder: 'Enter your full name',
      emailLabel: 'Email Address',
      emailPlaceholder: 'you@example.com',
      passwordLabel: 'Password',
      passwordPlaceholder: 'At least 6 characters',
      founderPasscodeLabel: 'Secret Founder Code',
      founderPasscodePlaceholder: 'Enter secret founder code',
      founderClaimHeading: 'First-Time Founder Setup',
      founderClaimBody:
        'No secret founder code is set in the environment yet. Verify your founder email and create a private code to protect Founder & Creator access.',
      founderClaimButton: 'Set Up & Verify Founder Access',
      founderLoginButton: 'Verify Secret Code & Sign In',
      founderVerifyToggle: 'Verify as Founder with Secret Code',
      founderVerifySectionTitle: 'Founder Secret Code Verification',
      founderVerifyBody:
        'Claiming a name or signing in with Google alone does not grant founder access. Enter the secret founder code here to unlock Founder Dashboard. Never share or guess it in chat.',
      signInButton: 'Sign In',
      registerButton: 'Create Account',
      signOutButton: 'Sign Out',
      saveProfileButton: 'Save Profile',
      profileSaved: 'Profile updated.',
      profileSectionTitle: 'Profile Settings',
      roleLabel: 'Account Role',
      memberRoleValue: 'Standard User',
      founderRoleValue: 'Founder & Creator · ALPHANOVA AI',
      founderGreetingTitle: 'Welcome back, Alfan Mudi',
      founderGreetingBody: 'Verified via secret founder code as Founder & Creator of ALPHANOVA AI.',
      memberGreetingTitle: (name: string) => `Welcome, ${name}`,
      openFounderDashboard: 'Open Founder Dashboard',
      googleSignInButton: 'Continue with Google (Standard Access)',
      orDivider: 'or use email & code',
      firebaseVerifiedNote: 'Authenticated via Firebase Auth (Google)',
      ordinaryAccessNote:
        'All users start with standard access. Founder privileges require entering the secret founder code verified by the backend — never by claiming a name in chat or voice.',
      close: 'Close',
    },
    founderDashboard: {
      eyebrow: 'Private Founder Workspace',
      title: 'Founder Dashboard',
      subtitle:
        'Verified backend workspace for Alfan Mudi, Founder & Creator of ALPHANOVA AI.',
      refreshButton: 'Refresh Data',
      loading: 'Verifying founder session...',
      accessDeniedTitle: 'Founder Access Required',
      accessDeniedBody:
        'This private dashboard is restricted to the verified ALPHANOVA AI founder account. Ordinary users can continue using the chat interface normally.',
      backToChat: 'Return to Chat',
      tabs: {
        overview: 'Overview',
        users: 'User Management',
        analytics: 'AI Analytics',
        system: 'System Management',
      },
      identitySection: 'Verified Founder Identity',
      nameLabel: 'Full Name',
      roleLabel: 'Position',
      projectLabel: 'Project',
      emailLabel: 'Verified Email',
      overviewCards: {
        totalUsers: 'Total Registered Users',
        activeUsers: 'Active Users',
        active24hSub: (n: number) => `${n} active in last 24h`,
        newRegistrations: 'New Registrations (7d)',
        new24hSub: (n: number) => `${n} in last 24h`,
        totalConversations: 'Total AI Conversations',
        totalMessagesSub: (n: number) => `${n} recorded messages`,
      },
      usersSection: {
        title: 'Registered User Accounts',
        subtitle: 'Search users, inspect account status, and manage ordinary user access securely.',
        searchPlaceholder: 'Search by name or email...',
        filterAll: 'All',
        filterActive: 'Active',
        filterSuspended: 'Suspended',
        emptyTitle: 'No registered users match this view',
        emptyBody: 'New user accounts will appear here as soon as members register.',
        columns: {
          user: 'User',
          status: 'Status',
          language: 'Language',
          conversations: 'Chats',
          joined: 'Joined',
          lastActive: 'Last Active',
          action: 'Access',
        },
        statusActive: 'Active',
        statusSuspended: 'Suspended',
        suspendButton: 'Suspend',
        activateButton: 'Reactivate',
        confirmSuspend: 'Confirm suspend?',
        cancel: 'Cancel',
      },
      analyticsSection: {
        title: 'AI Usage & Performance',
        subtitle: 'Live database metrics for AI prompts, bilingual usage, response latency, and errors.',
        totalRequests: 'Total AI Requests',
        successRate: 'Successful Responses',
        errorCount: 'API Errors',
        avgLatency: 'Avg. Latency',
        p95Latency: 'P95 Latency',
        languageSplit: 'Language Breakdown',
        englishLabel: 'English',
        swahiliLabel: 'Kiswahili',
        dailyBreakdownTitle: '7-Day Activity Log',
        recentEventsTitle: 'Recent AI Request Log',
        noEvents: 'No AI requests recorded yet.',
        statusSuccess: 'Success',
        statusError: 'Error',
        statusAborted: 'Aborted',
      },
      systemSection: {
        title: 'System & Connection Management',
        subtitle: 'Manage application behavior, check database connectivity, and test the AI engine.',
        connectionsTitle: 'Backend Connections',
        dbStatusLabel: 'Database (SQLite)',
        dbConnected: 'Connected',
        dbDisconnected: 'Disconnected',
        geminiStatusLabel: 'ALPHANOVA AI Engine',
        aiKeyReady: 'Key Configured',
        aiKeyMissing: 'Key Missing',
        firebaseStatusLabel: 'Firebase (Auth & Firestore)',
        firebaseConnected: 'Connected',
        firebaseNotConfigured: 'Not configured',
        firebaseAuthLabel: 'Firebase Authentication',
        firebaseAuthSignedIn: (email: string) => `Verified (${email})`,
        firebaseAuthMissing: 'Google Firebase session required to query Firestore directly',
        connectGoogleButton: 'Sign In with Google (Verify Firebase)',
        firestorePermissionsTitle: 'Firestore Permissions & Connectivity Audit',
        firestoreRealCountNote:
          'Registered user counts, accounts, conversations, and analytics below are queried live from Firestore with zero sample or placeholder data.',
        testAiButton: 'Test AI Connection',
        testingAi: 'Testing...',
        testAiSuccess: (ms: number, model: string) => `Connected to ${model} in ${ms} ms`,
        settingsTitle: 'Application Settings',
        allowRegistrationsLabel: 'Allow New User Registrations',
        allowRegistrationsHelp: 'Control whether ordinary users can create new accounts.',
        maintenanceModeLabel: 'Maintenance Mode',
        maintenanceModeHelp: 'Temporarily pause chat for ordinary users while keeping founder access open.',
        defaultLanguageLabel: 'Default Language',
        aiModelLabel: 'Active AI Engine',
        maxHistoryTurnsLabel: 'Context History Turns',
        saveSettingsButton: 'Save Settings',
        settingsSaved: 'Application settings saved.',
        securityAuditTitle: 'Security & Audit Trail',
        blockedClaimsLabel: 'Blocked Privilege Claims',
        verificationModeLabel: 'Founder Verification',
        modeEnvSecret: 'Environment secret (FOUNDER_ACCESS_CODE)',
        modeClaimedHash: 'Claimed server scrypt hash',
        uptimeLabel: 'Server Uptime',
        nodeVersionLabel: 'Node Runtime',
        noSecurityEvents: 'No security events recorded yet.',
        securityNote:
          'All founder privileges, user access changes, and settings updates are enforced by Firestore Security Rules and verified on the server.',
      },
    },
    pwa: {
      installButton: 'Install Free',
      installShort: 'Install Free',
      installAppTitle: 'Install ALPHANOVA AI — Free',
      installAppSubtitle:
        'Free to install and use on your phone or desktop — free chat, voice, and music studio.',
      close: 'Close',
      iosHeading: 'Install on iPhone or iPad (Safari)',
      iosSteps: [
        'Tap the Share button in the Safari toolbar.',
        'Scroll down and choose "Add to Home Screen".',
        'Tap "Add" to launch ALPHANOVA AI from your home screen.',
      ],
      browserHeading: 'Install from your browser',
      browserSteps: [
        'Android (Chrome): Open the browser menu (three dots) and tap "Install app" or "Add to Home screen".',
        'Desktop (Chrome or Edge): Click the install icon in the right side of the address bar.',
        'Once installed, ALPHANOVA AI opens in its own window with offline shell support.',
      ],
      desktopNote:
        'Tip: Always visit the published website URL directly in your browser (not inside an embedded preview) to see the one-tap install button.',
      offlineTitle: 'You are offline',
      offlineBody:
        'Saved conversations remain viewable. Reconnect to send new messages to ALPHANOVA AI.',
    },
    share: {
      buttonLabel: 'Share Link',
      modalTitle: 'Share ALPHANOVA AI',
      modalSubtitle: 'Send this easy /alphanova link or QR code to friends so they can open and install the app.',
      linkLabel: 'Easy access link',
      copyLink: 'Copy link',
      copied: 'Copied',
      shareNative: 'Share to apps',
      shareText: 'Open and install ALPHANOVA AI — bilingual Swahili & English assistant:',
      qrLabel: 'Scan QR Code',
      qrHint: 'Anyone can scan this with their phone camera to open ALPHANOVA AI.',
      downloadQr: 'Download QR image',
      previewWarning:
        'You are viewing a private preview link. Publish or share the live URL first so other people can open your link publicly.',
      customDomainTitle: 'Want a super-short custom link (like alphanova.co.tz or bit.ly/alphanova)?',
      customDomainSteps: [
        'First, publish ALPHANOVA AI to get your live public website URL.',
        'For a free short link, paste that published URL into a shortener like TinyURL or Bitly and choose the alias "alphanova" (if available).',
        'For your own domain (like alphanova.app or alphanova.co.tz), register it with a domain registrar and point it to your published site.',
      ],
      close: 'Close',
    },
    voice: {
      talkButton: 'Talk Live',
      micAriaLabel: 'Start live voice conversation with ALPHANOVA AI',
      modalTitle: 'ALPHANOVA AI Voice',
      modalSubtitle: 'Speak naturally in English or Kiswahili — interrupt anytime.',
      statusIdle: 'Ready to talk',
      statusConnecting: 'Connecting voice...',
      statusListening: 'Listening... speak now',
      statusSpeaking: 'ALPHANOVA AI is speaking',
      statusMuted: 'Microphone muted',
      statusError: 'Connection issue',
      voiceLabel: 'Voice',
      startSession: 'Start Voice Call',
      endSession: 'End Conversation',
      muteMic: 'Mute',
      unmuteMic: 'Unmute',
      interrupt: 'Interrupt',
      retry: 'Try Again',
      saveToChat: 'Save to Chat',
      transcriptEmpty: 'Your live spoken conversation will appear here.',
      youSaid: 'You',
      aiSaid: 'ALPHANOVA AI',
      listen: 'Listen',
      stopAudio: 'Stop',
      loadingAudio: 'Loading...',
      audioError: 'Could not play audio.',
      hint: 'ALPHANOVA real-time voice assistant. Use headphones for the clearest experience.',
      close: 'Close',
    },
    footer: {
      tagline: 'ALPHANOVA AI · Free Bilingual Swahili & English Assistant',
      privacyNote: 'Chat history is stored locally on your device.',
    },
  },
  sw: {
    brandName: 'ALPHANOVA AI',
    nav: {
      welcome: 'Karibu',
      chat: 'Mazungumzo',
      history: 'Historia',
      capabilities: 'Uwezo',
      founder: 'Mwanzilishi',
      newChat: 'Mazungumzo Mapya',
      account: 'Akaunti',
      signIn: 'Ingia',
      openMenu: 'Fungua menyu na historia',
      closeMenu: 'Funga menyu',
    },
    language: {
      label: 'Lugha',
      english: 'English',
      swahili: 'Kiswahili',
      hint: 'Majibu hubadilika kulingana na lugha uliyochagua.',
    },
    welcome: {
      eyebrow: 'Akili ya Lugha Mbili · Kiswahili na Kiingereza',
      headline: 'Majibu fasaha, uandishi wa haraka, na fikra makini kwa lugha mbili.',
      subheadline:
        'ALPHANOVA AI imeundwa kwa uwazi wa hali ya juu katika Kiswahili na Kiingereza. Uliza maswali, andaa nyaraka, andika msimbo, au badilisha lugha kwa urahisi kwenye simu yako ya Android, kishikwambi, au kompyuta.',
      primaryCta: 'Anza Mazungumzo',
      secondaryCta: 'Angalia Uwezo',
      quickInputPlaceholder: 'Uliza ALPHANOVA AI chochote kwa Kiswahili au Kiingereza...',
      quickSend: 'Uliza sasa',
      promptsHeading: 'Jaribu swali mara moja',
      promptsSubheading: 'Chagua mfano wowote hapa chini ili kuanza mazungumzo papo hapo.',
      highlightsHeading: 'Imeundwa kwa umakini wa kila siku',
      highlightsSubheading:
        'Kila kipengele kimepangwa kwa usomaji rahisi, urambazaji wa haraka, na historia salama kwenye kifaa chako.',
      highlights: [
        {
          index: '01.',
          title: 'Ufasaha wa Kiswahili na Kiingereza',
          description:
            'Badilisha muonekano mzima wa mfumo na lugha ya majibu kati ya Kiswahili na Kiingereza kwa mguso mmoja.',
        },
        {
          index: '02.',
          title: 'Historia Iliyopangwa Vizuri',
          description:
            'Mazungumzo yako yote huhifadhiwa kwenye kivinjari chako yakiwa na utafutaji wa haraka na uwezo wa kubadili majina.',
        },
        {
          index: '03.',
          title: 'Muonekano Bora Kwenye Kila Kifaa',
          description:
            'Vitufe vikubwa kwa simu za Android, menyu inayonyumbulika kwenye vishikwambi, na eneo pana kwenye kompyuta.',
        },
      ],
    },
    chat: {
      emptyTitle: 'Anza mazungumzo mapya',
      emptyBody:
        'Uliza swali lolote, weka maandishi ya kutafsiri kati ya Kiswahili na Kiingereza, au chagua pendekezo hapa chini.',
      inputPlaceholder: 'Andika ujumbe kwa ALPHANOVA AI...',
      send: 'Tuma',
      stop: 'Simamisha',
      sendingHint: 'Inaandaa jibu...',
      keyboardHint: 'Bonyeza Enter kutuma · Shift + Enter kwa mstari mpya',
      copy: 'Nakili',
      copied: 'Imenakiliwa',
      regenerate: 'Tengeneza tena',
      assistantLabel: 'ALPHANOVA AI',
      youLabel: 'Wewe',
      toggleSidebar: 'Onyesha au ficha historia',
      renameTitle: 'Badili jina la mazungumzo',
      saveTitle: 'Hifadhi',
      cancelEdit: 'Ghairi',
      untitledChat: 'Mazungumzo Mapya',
      thinking: 'ALPHANOVA inafikiria...',
      connectionErrorTitle: 'Imeshindwa kukamilisha ombi',
      retry: 'Jaribu tena',
    },
    media: {
      attachAriaLabel: 'Ambatisha picha au video',
      attachTitle: 'Ambatisha picha (JPG, PNG, WEBP) au video (MP4, MOV, WEBM)',
      removeAttachment: 'Ondoa faili',
      processingAttachment: 'Inaandaa faili...',
      analyzingImage: 'Inasoma picha yako...',
      analyzingVideo: 'Inaangalia na kuchambua video yako...',
      download: 'Pakua',
      editAndDownload: 'Hariri & Pakua',
      editedBadge: 'Imehaririwa',
      savedLocallyUnavailable: 'Preview ilifutwa baada ya ku-reload ili kuhifadhi nafasi ya kifaa',
      composerHint: 'JPG, PNG, WEBP (juu MB 10) · MP4, MOV, WEBM (juu MB 20)',
      editorTitle: 'Kihariri cha Picha cha Bure',
      editorSubtitle: 'Filter, mwangaza, zungusha, geuza na maandishi — bure kabisa',
      editorLoading: 'Inapakia picha...',
      closeEditor: 'Funga kihariri',
      presetsLabel: 'Filter',
      presetOriginal: 'Asili',
      presetVivid: 'Angavu',
      presetWarm: 'Joto',
      presetCool: 'Baridi',
      presetBw: 'Nyeusi/Nyeupe',
      presetSepia: 'Sepia',
      presetFade: 'Laini',
      brightnessLabel: 'Mwangaza',
      contrastLabel: 'Tofauti (Contrast)',
      saturationLabel: 'Rangi (Saturation)',
      blurLabel: 'Ukungu (Blur)',
      rotateLabel: 'Zungusha',
      flipLabel: 'Geuza',
      resetLabel: 'Rudisha',
      captionLabel: 'Maandishi Kwenye Picha',
      captionPlaceholder: 'Andika neno kwenye picha...',
      posTop: 'Juu',
      posCenter: 'Kati',
      posBottom: 'Chini',
      downloadEdited: 'Pakua PNG',
      sendEditedToChat: 'Hifadhi Kwenye Chat',
      applyingLabel: 'Inachakata...',
    },
    history: {
      sidebarTitle: 'Historia ya Mazungumzo',
      pageTitle: 'Mazungumzo Yaliyohifadhiwa',
      pageSubtitle:
        'Kagua, tafuta, badili jina, au endelea na mazungumzo yoyote yaliyohifadhiwa kwenye kifaa hiki.',
      searchPlaceholder: 'Tafuta mazungumzo...',
      emptyTitle: 'Bado hakuna mazungumzo yaliyohifadhiwa',
      emptyBody:
        'Ukishaanza kuzungumza na ALPHANOVA AI, historia yako itaonekana hapa kwa ufikiaji wa haraka.',
      startFirstChat: 'Anza Mazungumzo ya Kwanza',
      noMatches: 'Hakuna mazungumzo yanayolingana na utafutaji wako.',
      clearAll: 'Futa yote',
      confirmClearAll: 'Thibitisha kufuta yote?',
      confirmDelete: 'Futa?',
      cancel: 'Ghairi',
      delete: 'Futa',
      rename: 'Badili jina',
      open: 'Fungua mazungumzo',
      messagesCount: (count: number) => (count === 1 ? 'Ujumbe 1' : `Ujumbe ${count}`),
      groups: {
        today: 'Leo',
        yesterday: 'Jana',
        earlier: 'Mapema',
      },
      filterAll: 'Yote',
    },
    capabilities: {
      pageTitle: 'Imeundwa kwa Uwazi wa Lugha Mbili',
      pageSubtitle:
        'ALPHANOVA AI inaunganisha muonekano wa kisasa na usaidizi fasaha wa Kiswahili na Kiingereza kwa kazi, masomo, na miradi ya teknolojia.',
      startChatCta: 'Fungua Eneo la Mazungumzo',
      pillars: [
        {
          index: '01.',
          title: 'Uandishi na Tafsiri ya Lugha Mbili',
          summary:
            'Andaa barua, mapendekezo ya miradi, na ripoti kwa Kiswahili Sanifu au Kiingereza kwa mtiririko wa asili.',
          examples: [
            'Barua rasmi na mapendekezo ya kibiashara',
            'Tafsiri sahihi kati ya Kiingereza na Kiswahili',
            'Uhakiki wa sarufi na uboreshaji wa sauti ya uandishi',
          ],
        },
        {
          index: '02.',
          title: 'Utafiti, Muhtasari na Masomo',
          summary:
            'Chambua mada ndefu kuwa hoja fupi zenye kueleweka, miongozo ya masomo, na hatua za utekelezaji.',
          examples: [
            'Ratiba za masomo na mazoezi ya kujipima',
            'Ufafanuzi wa dhana ngumu kwa lugha nyepesi',
            'Kugeuza kumbukumbu za vikao kuwa majukumu',
          ],
        },
        {
          index: '03.',
          title: 'Usaidizi wa Programu na Teknolojia',
          summary:
            'Kagua msimbo, jifunze mifumo ya uhandisi wa programu, na upate mifano safi ya TypeScript, Python, au SQL.',
          examples: [
            'Maelezo ya hatua kwa hatua ya kutatua hitilafu',
            'Msimbo uliopangwa vizuri tayari kunakiliwa',
            'Mwongozo wa muundo wa hifadhidata na API',
          ],
        },
      ],
      responsiveTitle: 'Bora Kwenye Simu, Vishikwambi na Kompyuta',
      responsiveBody:
        'Iwe unatumia ALPHANOVA AI kwenye simu ya Android ukiwa safarini au kwenye kompyuta ofisini, kila kitufe ni rahisi kufikia na kusomeka.',
      devicePoints: [
        {
          label: 'Android na Simu',
          detail: 'Vitufe vyenye ukubwa wa angalau 44px, menyu fupi juu, na kisanduku cha kuandika kinachokaa salama na kibodi.',
        },
        {
          label: 'Vishikwambi (Tablets)',
          detail: 'Droo ya historia inayofunguka kwa ulaini na upana mzuri wa usomaji.',
        },
        {
          label: 'Kompyuta',
          detail: 'Historia inayoonekana pembeni muda wote, mikato ya kibodi, na eneo kamili la mazungumzo.',
        },
      ],
    },
    auth: {
      modalTitleSignIn: 'Akaunti na Ufikiaji wa Mwanzilishi',
      modalTitleAccount: 'Akaunti Yako',
      tabMemberSignIn: 'Ingia (Mtumiaji)',
      tabMemberRegister: 'Fungua Akaunti',
      tabFounderSignIn: 'Ingia (Mwanzilishi)',
      fullNameLabel: 'Jina Kamili',
      fullNamePlaceholder: 'Weka jina lako kamili',
      emailLabel: 'Barua Pepe',
      emailPlaceholder: 'jina@mfano.com',
      passwordLabel: 'Nenosiri',
      passwordPlaceholder: 'Angalau herufi 6',
      founderPasscodeLabel: 'Code ya Siri ya Founder',
      founderPasscodePlaceholder: 'Ingiza code ya siri ya founder',
      founderClaimHeading: 'Usanidi wa Kwanza wa Founder',
      founderClaimBody:
        'Bado hakuna code ya siri ya founder iliyowekwa kwenye seva. Thibitisha barua pepe yako ya founder na uunde code ya siri kulinda mamlaka ya Mwanzilishi.',
      founderClaimButton: 'Weka Code & Thibitisha Founder',
      founderLoginButton: 'Thibitisha Code & Ingia',
      founderVerifyToggle: 'Thibitisha kama Founder kwa Code ya Siri',
      founderVerifySectionTitle: 'Uthibitisho wa Code ya Siri ya Founder',
      founderVerifyBody:
        'Kutaja jina au kuingia na Google pekee hakutoi mamlaka ya founder. Ingiza code ya siri ya founder hapa ili kufungua Dashibodi ya Mwanzilishi. Usiandike wala kuibahatisha kwenye mazungumzo.',
      signInButton: 'Ingia',
      registerButton: 'Fungua Akaunti',
      signOutButton: 'Toka',
      saveProfileButton: 'Hifadhi Wasifu',
      profileSaved: 'Wasifu umehifadhiwa.',
      profileSectionTitle: 'Mipangilio ya Wasifu',
      roleLabel: 'Daraja la Akaunti',
      memberRoleValue: 'Mtumiaji wa Kawaida',
      founderRoleValue: 'Mwanzilishi na Mbunifu · ALPHANOVA AI',
      founderGreetingTitle: 'Karibu tena, Alfan Mudi',
      founderGreetingBody: 'Umethibitishwa kwa code ya siri kama Mwanzilishi na Mbunifu wa ALPHANOVA AI.',
      memberGreetingTitle: (name: string) => `Karibu, ${name}`,
      openFounderDashboard: 'Fungua Dashibodi ya Mwanzilishi',
      googleSignInButton: 'Endelea na Google (Mtumiaji wa Kawaida)',
      orDivider: 'au tumia barua pepe na code',
      firebaseVerifiedNote: 'Imethibitishwa kupitia Firebase Auth (Google)',
      ordinaryAccessNote:
        'Kila mtu huanza kama mtumiaji wa kawaida. Mamlaka ya founder hutolewa tu baada ya seva kuthibitisha code ya siri ya founder — si kwa kutaja jina kwenye mazungumzo au sauti.',
      close: 'Funga',
    },
    founderDashboard: {
      eyebrow: 'Eneo la Siri la Mwanzilishi',
      title: 'Dashibodi ya Mwanzilishi',
      subtitle:
        'Dashibodi ya usimamizi iliyothibitishwa kwa Alfan Mudi, Mwanzilishi na Mbunifu wa ALPHANOVA AI.',
      refreshButton: 'Sasisha Takwimu',
      loading: 'Inathibitisha kikao cha mwanzilishi...',
      accessDeniedTitle: 'Ufikiaji wa Mwanzilishi Unahitajika',
      accessDeniedBody:
        'Dashibodi hii ya siri ni kwa ajili ya akaunti iliyothibitishwa ya mwanzilishi wa ALPHANOVA AI pekee. Watumiaji wa kawaida wanaweza kuendelea kutumia mazungumzo kama kawaida.',
      backToChat: 'Rudi Kwenye Mazungumzo',
      tabs: {
        overview: 'Muhtasari',
        users: 'Watumiaji',
        analytics: 'Takwimu za AI',
        system: 'Mfumo',
      },
      identitySection: 'Utambulisho wa Mwanzilishi Uliothibitishwa',
      nameLabel: 'Jina Kamili',
      roleLabel: 'Wadhifa',
      projectLabel: 'Mradi',
      emailLabel: 'Barua Pepe Iliyothibitishwa',
      overviewCards: {
        totalUsers: 'Jumla ya Watumiaji',
        activeUsers: 'Watumiaji Hai',
        active24hSub: (n: number) => `${n} hai saa 24 zilizopita`,
        newRegistrations: 'Usajili Mpya (Siku 7)',
        new24hSub: (n: number) => `${n} saa 24 zilizopita`,
        totalConversations: 'Jumla ya Mazungumzo ya AI',
        totalMessagesSub: (n: number) => `Jumbe ${n} zilizorekodiwa`,
      },
      usersSection: {
        title: 'Akaunti za Watumiaji Waliosajiliwa',
        subtitle: 'Tafuta watumiaji, kagua hali ya akaunti, na simamia ufikiaji wao kwa usalama.',
        searchPlaceholder: 'Tafuta kwa jina au barua pepe...',
        filterAll: 'Wote',
        filterActive: 'Hai',
        filterSuspended: 'Waliosimamishwa',
        emptyTitle: 'Hakuna watumiaji wanaolingana na kichujio hiki',
        emptyBody: 'Akaunti mpya za watumiaji zitaonekana hapa pindi wanapojisajili.',
        columns: {
          user: 'Mtumiaji',
          status: 'Hali',
          language: 'Lugha',
          conversations: 'Mazungumzo',
          joined: 'Alijiunga',
          lastActive: 'Shughuli ya Mwisho',
          action: 'Hatua',
        },
        statusActive: 'Hai',
        statusSuspended: 'Imesimamishwa',
        suspendButton: 'Simamisha',
        activateButton: 'Rejesha',
        confirmSuspend: 'Thibitisha kusimamisha?',
        cancel: 'Ghairi',
      },
      analyticsSection: {
        title: 'Matumizi na Utendaji wa AI',
        subtitle: 'Takwimu halisi kutoka hifadhidata kuhusu maombi ya AI, lugha, kasi, na hitilafu.',
        totalRequests: 'Jumla ya Maombi ya AI',
        successRate: 'Majibu Yaliyofanikiwa',
        errorCount: 'Hitilafu za API',
        avgLatency: 'Wastani wa Kasi',
        p95Latency: 'Kasi ya P95',
        languageSplit: 'Mgawanyo wa Lugha',
        englishLabel: 'Kiingereza',
        swahiliLabel: 'Kiswahili',
        dailyBreakdownTitle: 'Rekodi ya Siku 7',
        recentEventsTitle: 'Maombi ya Hivi Karibuni ya AI',
        noEvents: 'Bado hakuna maombi ya AI yaliyorekodiwa.',
        statusSuccess: 'Imefanikiwa',
        statusError: 'Hitilafu',
        statusAborted: 'Imesitishwa',
      },
      systemSection: {
        title: 'Usimamizi wa Mfumo na Muunganisho',
        subtitle: 'Simamia mipangilio ya programu, kagua hifadhidata, na pima muunganisho wa injini ya AI.',
        connectionsTitle: 'Miunganisho ya Seva',
        dbStatusLabel: 'Hifadhidata (SQLite)',
        dbConnected: 'Imeunganishwa',
        dbDisconnected: 'Haijaunganishwa',
        geminiStatusLabel: 'Injini ya ALPHANOVA AI',
        aiKeyReady: 'Ufunguo Upo',
        aiKeyMissing: 'Ufunguo Haupo',
        firebaseStatusLabel: 'Firebase (Auth na Firestore)',
        firebaseConnected: 'Imeunganishwa',
        firebaseNotConfigured: 'Haijasanidiwa',
        firebaseAuthLabel: 'Firebase Authentication',
        firebaseAuthSignedIn: (email: string) => `Imethibitishwa (${email})`,
        firebaseAuthMissing: 'Kikao cha Google Firebase kinahitajika kusoma Firestore moja kwa moja',
        connectGoogleButton: 'Ingia na Google (Thibitisha Firebase)',
        firestorePermissionsTitle: 'Ukaguzi wa Ruhusa na Muunganisho wa Firestore',
        firestoreRealCountNote:
          'Idadi ya watumiaji waliosajiliwa, akaunti, mazungumzo, na takwimu hapa chini zinasomwa moja kwa moja kutoka Firestore bila data ya mfano.',
        testAiButton: 'Pima Muunganisho wa AI',
        testingAi: 'Inapima...',
        testAiSuccess: (ms: number, model: string) => `Imeunganishwa na ${model} kwa ${ms} ms`,
        settingsTitle: 'Mipangilio ya Programu',
        allowRegistrationsLabel: 'Ruhusu Usajili Mpya',
        allowRegistrationsHelp: 'Dhibiti kama watumiaji wa kawaida wanaweza kufungua akaunti mpya.',
        maintenanceModeLabel: 'Hali ya Matengenezo',
        maintenanceModeHelp: 'Simamisha mazungumzo kwa watumiaji wa kawaida kwa muda huku mwanzilishi akiendelea.',
        defaultLanguageLabel: 'Lugha Chaguo-msingi',
        aiModelLabel: 'Injini ya AI Inayotumika',
        maxHistoryTurnsLabel: 'Urefu wa Historia ya Mazungumzo',
        saveSettingsButton: 'Hifadhi Mipangilio',
        settingsSaved: 'Mipangilio ya mfumo imehifadhiwa.',
        securityAuditTitle: 'Ukaguzi wa Usalama',
        blockedClaimsLabel: 'Majaribio Yaliyozuiwa',
        verificationModeLabel: 'Uthibitishaji wa Mwanzilishi',
        modeEnvSecret: 'Siri ya mazingira (FOUNDER_ACCESS_CODE)',
        modeClaimedHash: 'Nenosiri lililosajiliwa kwa scrypt',
        uptimeLabel: 'Muda wa Seva Hewani',
        nodeVersionLabel: 'Toleo la Node',
        noSecurityEvents: 'Bado hakuna matukio ya usalama yaliyorekodiwa.',
        securityNote:
          'Mamlaka yote ya mwanzilishi, udhibiti wa watumiaji, na mipangilio vinasimamiwa na Sheria za Usalama za Firestore na seva.',
      },
    },
    pwa: {
      installButton: 'Sakinisha Bure',
      installShort: 'Sakinisha Bure',
      installAppTitle: 'Sakinisha ALPHANOVA AI — Bure',
      installAppSubtitle:
        'Ni bure kusakinisha na kutumia kwenye simu au kompyuta — chat, sauti na studio ya muziki ni bure.',
      close: 'Funga',
      iosHeading: 'Sakinisha kwenye iPhone au iPad (Safari)',
      iosSteps: [
        'Gusa kitufe cha Share kwenye upau wa Safari.',
        'Sogeza chini kisha uchague "Add to Home Screen".',
        'Gusa "Add" ili kufungua ALPHANOVA AI moja kwa moja kutoka skrini ya nyumbani.',
      ],
      browserHeading: 'Sakinisha kupitia kivinjari chako',
      browserSteps: [
        'Android (Chrome): Fungua menyu ya kivinjari (nukta tatu) kisha gusa "Sakinisha programu" au "Add to Home screen".',
        'Kompyuta (Chrome au Edge): Bofya ikoni ya kusakinisha upande wa kulia wa upau wa anwani.',
        'Baada ya kusakinisha, ALPHANOVA AI itafunguka katika dirisha lake bila upau wa kivinjari.',
      ],
      desktopNote:
        'Kidokezo: Fungua kiungo cha tovuti iliyochapishwa moja kwa moja kwenye kivinjari chako ili kupata chaguo la kusakinisha kwa mguso mmoja.',
      offlineTitle: 'Huna mtandao kwa sasa',
      offlineBody:
        'Mazungumzo yaliyohifadhiwa bado yanaonekana. Unganisha mtandao ili kutuma ujumbe mpya kwa ALPHANOVA AI.',
    },
    share: {
      buttonLabel: 'Shiriki Link',
      modalTitle: 'Shiriki ALPHANOVA AI',
      modalSubtitle:
        'Tuma kiungo hiki rahisi cha /alphanova au QR code kwa watu wengine ili wafungue na kusakinisha app.',
      linkLabel: 'Kiungo rahisi cha kuingia',
      copyLink: 'Nakili link',
      copied: 'Imenakiliwa',
      shareNative: 'Shiriki kwenye app',
      shareText: 'Fungua na usakinishe ALPHANOVA AI — msaidizi wa Kiswahili na Kiingereza:',
      qrLabel: 'Changanua QR Code',
      qrHint: 'Mtu yeyote anaweza kuchanganua picha hii kwa kamera ya simu kufungua ALPHANOVA AI.',
      downloadQr: 'Pakua picha ya QR',
      previewWarning:
        'Unaangalia kiungo cha majaribio (preview). Chapisha tovuti au tumia kitufe cha Share ili watu wengine waweze kuifungua hadharani.',
      customDomainTitle: 'Unataka link fupi zaidi ya jina lako (mfano alphanova.co.tz au bit.ly/alphanova)?',
      customDomainSteps: [
        'Kwanza, chapisha ALPHANOVA AI ili upate kiungo cha tovuti iliyo hewani kwa watu wote.',
        'Kwa link fupi ya bure, weka kiungo hicho kwenye huduma kama TinyURL au Bitly kisha chagua jina "alphanova" (kama halijatumiwa).',
        'Kwa kikoa chako binafsi (kama alphanova.app au alphanova.co.tz), kisajili na ukiunganishe na tovuti yako iliyochapishwa.',
      ],
      close: 'Funga',
    },
    voice: {
      talkButton: 'Ongea Moja kwa Moja',
      micAriaLabel: 'Anza mazungumzo ya sauti na ALPHANOVA AI',
      modalTitle: 'Sauti ya ALPHANOVA AI',
      modalSubtitle: 'Ongea kwa Kiswahili au Kiingereza — unaweza kukatiza wakati wowote.',
      statusIdle: 'Tayari kuzungumza',
      statusConnecting: 'Inaunganisha sauti...',
      statusListening: 'Inakusikiliza... ongea sasa',
      statusSpeaking: 'ALPHANOVA AI inaongea',
      statusMuted: 'Maikrofoni imezimwa',
      statusError: 'Tatizo la muunganisho',
      voiceLabel: 'Sauti',
      startSession: 'Anza Simu ya Sauti',
      endSession: 'Maliza Mazungumzo',
      muteMic: 'Nyamazisha',
      unmuteMic: 'Washa Maikrofoni',
      interrupt: 'Katiza',
      retry: 'Jaribu Tena',
      saveToChat: 'Hifadhi kwenye Chat',
      transcriptEmpty: 'Mazungumzo yenu ya sauti yataonekana hapa moja kwa moja.',
      youSaid: 'Wewe',
      aiSaid: 'ALPHANOVA AI',
      listen: 'Sikiliza',
      stopAudio: 'Simamisha',
      loadingAudio: 'Inaandaa...',
      audioError: 'Imeshindwa kucheza sauti.',
      hint: 'Msaidizi wa sauti ya moja kwa moja wa ALPHANOVA. Tumia vipokea sauti kwa ubora zaidi.',
      close: 'Funga',
    },
    footer: {
      tagline: 'ALPHANOVA AI · Msaidizi wa Bure wa Kiswahili na Kiingereza',
      privacyNote: 'Historia ya mazungumzo huhifadhiwa kwenye kifaa chako pekee.',
    },
  },
};

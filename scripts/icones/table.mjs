// Correspondance entre les noms d'icônes du CRM et la famille Phosphor (une seule famille dans toute l'interface).
// MENU : icône de chaque rubrique. NOMS : tout le reste (cœur, modules, anciens choix Lucide et Iconsax).
// Après une modification : node scripts/icones/phosphor.mjs <dossier assets de @phosphor-icons/core>

export const MENU = {
  today: 'headset', entrainement: 'waveform', agenda: 'calendar-dots', prospects: 'address-book', leads: 'user-focus',
  pipeline: 'kanban', tasks: 'list-checks',
  telephone: 'phone', mail: 'envelope-simple', devis: 'receipt', clients: 'handshake', payments: 'wallet',
  campagnes: 'megaphone-simple', modeles: 'stack', contenu: 'film-slate', sources: 'chart-pie-slice',
  assistants: 'head-circuit', automatisations: 'flow-arrow',
  messages: 'chat-circle-dots', groupes: 'users-three', visio: 'video-camera',
  dashboard: 'gauge', reports: 'chart-line', carte: 'map-pin-area', visiteurs: 'broadcast',
  comptes: 'user-gear', marche: 'trend-up',
  formations: 'play-circle', tools: 'wrench', settings: 'gear-six',
};

const LISTE = `
  search=magnifying-glass plus=plus plusRond=plus-circle x=x check=check coche=check check2=check-circle circle-check=check-circle
  check-circle=check-circle circle-check-big=check-circle checkSquare=check-square square-check=check-square
  square-check-big=check-square square=square circle=circle minus=minus ban=prohibit
  chevronRight=caret-right chevron-right=caret-right chevD=caret-right cal-d=caret-right rap-chevron=caret-down
  chevronLeft=caret-left chevron-left=caret-left chevG=caret-left cal-g=caret-left
  chevronDown=caret-down chevron-down=caret-down chev-down=caret-down chevB=caret-down cal-bas=caret-down
  chevronUp=caret-up chevron-up=caret-up
  arrowRight=arrow-right arrow-right=arrow-right rap-fleche=arrow-right ceo-fleche=arrow-right arrowLeft=arrow-left arrow-left=arrow-left
  aj-haut=arrow-up ceo-haut=arrow-up arrow-up=arrow-up arrow-down=arrow-down arrowUpDown=arrows-down-up trier=arrows-down-up
  arrow-up-right=arrow-up-right arrow-down-right=arrow-down-right aj-plus=plus pentagon=pentagon
  phone=phone tel=phone phoneCall=phone-call phone-call=phone-call phone-outgoing=phone-outgoing phone-incoming=phone-incoming
  phoneOff=phone-disconnect phone-off=phone-disconnect phone-missed=phone-x headset=headset
  mail=envelope-simple inbox=tray sms=chat-text whatsapp=whatsapp-logo send=paper-plane-tilt ia-send=paper-plane-right
  message-circle=chat-circle-dots message-square=chat-text messages-square=chats-circle texte=text-aa
  calendar=calendar-blank calendrier=calendar-blank calendar-days=calendar-dots calendarClock=calendar-check calendar-check=calendar-check
  calendar-clock=calendar-check calendar-plus=calendar-plus cal-plus=calendar-plus calendar-heart=calendar-heart
  clock=clock horloge=clock alarm-clock=alarm hourglass=hourglass-medium timer=timer history=clock-counter-clockwise undo=arrow-counter-clockwise
  refresh=arrows-clockwise repeat=repeat refresh-cw=arrows-clockwise skip=skip-forward
  users=users users-round=users-three user=user user-round=user userPlus=user-plus user-plus=user-plus user-check=user-check
  user-search=user-focus user-cog=user-gear user-x=user-minus contact=address-book organi=tree-structure shapes=shapes
  building=buildings batiment=buildings building-2=buildings briefcase=briefcase briefcase-business=briefcase home=house house=house
  handshake=handshake heart-handshake=handshake store=storefront
  fileText=file-text file-text=file-text doc=file-text file=file files=files file-pen-line=note-pencil fileSheet=table modele=article
  receipt=receipt scroll-text=scroll clipboard-list=clipboard-text clipboard-check=clipboard-text sticky-note=note note=note
  card=credit-card credit-card=credit-card wallet=wallet banknote=money euro=currency-eur dollar-sign=currency-dollar pound-sterling=currency-gbp circle-dollar-sign=currency-circle-dollar
  coins=coins hand-coins=hand-coins piggy-bank=piggy-bank landmark=bank paypal=paypal-logo percent=percent rap-pourcent=percent
  trash=trash trash-2=trash pencil=pencil-simple crayon=pencil-simple pen-line=pencil-simple-line copy=copy
  download=download-simple telecharger=download-simple upload=upload-simple printer=printer external=arrow-square-out
  external-link=arrow-square-out link=link-simple lien=link-simple share=share-network trombone=paperclip paperclip=paperclip
  alert=warning triangle-alert=warning info=info help=question circle-help=question
  shield-check=shield-check lock=lock-simple lock-open=lock-simple-open log-out=sign-out logout=sign-out key=key eye=eye eye-off=eye-slash
  sparkles=sparkle zap=lightning wand-sparkles=magic-wand bot=robot brain=brain cpu=cpu lightbulb=lightbulb rocket=rocket-launch
  mic=microphone micro=microphone micOff=microphone-slash mic-off=microphone-slash videoOff=video-camera-slash video-off=video-camera-slash play=play lecture=play rap-lecture=presentation-chart
  pause=pause stop=stop video=video-camera camera=camera monitor=monitor laptop=laptop smartphone=device-mobile tablet=device-tablet
  volume=speaker-high music=music-notes presentation=presentation-chart
  folder=folder folder-open=folder-open library=books book=book-open book-open=book-open graduation-cap=graduation-cap school=graduation-cap
  filter=funnel-simple list-filter=funnel-simple funnel=funnel sliders=sliders-horizontal sliders-horizontal=sliders-horizontal
  settings=gear-six settings-2=sliders-horizontal cog=gear-six wrench=wrench toolbox=toolbox hammer=hammer plug=plugs palette=palette
  database=database keyboard=keyboard command=command menu=list list=list-bullets list-checks=list-checks list-todo=list-checks
  table=table kanban=kanban grid=squares-four layout-grid=squares-four layout-dashboard=squares-four dashboard=squares-four
  panelLeft=sidebar-simple more=dots-three aj-points=dots-three points=dots-three moreV=dots-three-vertical grip=dots-six-vertical
  maximize=corners-out fullscreen=corners-out minimize=corners-in workflow=flow-arrow route=path network=graph webhook=webhooks-logo
  bell=bell star=star etoile=star heart=heart bookmark=bookmark-simple tag=tag flag=flag flame=fire target=target crosshair=crosshair
  award=medal trophy=trophy crown=crown-simple medal=medal gem=diamond gift=gift epingle=push-pin thumbs-up=thumbs-up sourire=smiley smile=smiley
  trendUp=trend-up trending-up=trend-up trendDown=trend-down trending-down=trend-down
  barChart=chart-bar chart-column=chart-bar chart-no-axes-column=chart-bar lineChart=chart-line-up chart-line=chart-line chart-spline=chart-line-up
  chart-pie=chart-pie-slice activity=pulse gauge=gauge radar=broadcast radio=broadcast footprints=footprints compass=compass
  mapPin=map-pin map-pin=map-pin lieu=map-pin map=map-trifold globe=globe earth=globe-hemisphere-west hash=hash sprout=plant
  moon=moon sun=sun shoppingBag=shopping-bag-open shopping-bag=shopping-bag-open megaphone=megaphone-simple package=package
  square-pen=pencil-simple-line calculator=calculator signature=signature quote=quotes code=code ticket=ticket magnet=magnet
  ix-receipt-text=receipt ix-user-search=user-focus ix-status-up=chart-line-up ix-call=phone ix-call-calling=phone-call ix-sms=envelope-simple
  ix-calendar=calendar-blank ix-profile-2user=users ix-people=users-three ix-setting-2=gear-six ix-global=globe ix-element-3=squares-four
  ix-wallet=wallet ix-chart=chart-bar ix-graph=chart-line-up ix-video=video-camera ix-message=chat-circle-dots ix-task=list-checks
`;
export const NOMS = Object.fromEntries(LISTE.trim().split(/\s+/).map((c) => c.split('=')));

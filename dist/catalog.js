// Role signals and company practices are deliberately separate. A role match alone
// never implies that a vacancy or a particular technology is available.
export const roles = {
  data: ['Data analyst','data analyst|business intelligence|data analytics|BI analyst','SQL|Power BI|Tableau|Excel|Python|Dashboards|Statistics|Data visualization|DAX|Pandas'],
  software: ['Software engineer','software engineer|software developer|full stack developer|full-stack engineer|frontend developer|backend developer|web developer|computer science','JavaScript|TypeScript|React|Python|Java|APIs|Node.js|HTML|CSS|C++|C#|Go|Git|Software development'],
  design: ['Product designer','product designer|UX designer|UI designer|UX/UI|UI/UX|user experience designer','Figma|Prototyping|User research|Wireframing|Design systems|UI design|UX design'],
  ml: ['Machine learning engineer','machine learning engineer|data scientist|AI engineer','Machine learning|PyTorch|TensorFlow|Python|Statistics|Deep learning|NLP'],
  cloud: ['Cloud engineer','cloud engineer|devops engineer|cloud architect|site reliability engineer','AWS|Azure|Docker|Kubernetes|Terraform|DevOps|Cloud systems'],
  marketing: ['Digital marketer','digital marketing|marketing specialist|growth marketer|marketing manager','SEO|Google Ads|Content marketing|Social media|Copywriting|Campaigns|Google Analytics|Performance marketing'],
  creative: ['Graphic designer','graphic designer|visual designer|brand designer','Graphic design|Illustrator|Photoshop|Branding|Typography|Figma|Motion graphics'],
  finance: ['Financial analyst','financial analyst|credit analyst|finance intern|accountant','Financial modeling|Accounting|Valuation|Credit analysis|Excel|Financial analysis|Forecasting'],
  hr: ['HR specialist','human resources|talent acquisition|recruiter|HR intern','Recruiting|Sourcing|Onboarding|HR analytics|Interviewing|Talent management'],
  sales: ['Business development associate','business development|sales executive|sales representative|account manager','Sales|CRM|Lead generation|Account management|Prospecting|Client servicing'],
  qa: ['QA engineer','QA engineer|quality assurance|software tester|test engineer','Test automation|Selenium|Playwright|Software testing|Regression testing|Cypress'],
  product: ['Product manager','product manager|product owner|product management','Product strategy|Roadmapping|Prioritization|Agile|Product discovery'],
};
export const aliases = {
  'Dashboards':['dashboard'], 'Data visualization':['data visualisation','data viz'], 'APIs':['API','REST','RESTful'],
  'React':['React.js','ReactJS'], 'Node.js':['nodejs','node js'], 'Power BI':['powerbi'], 'JavaScript':['JS'], 
  'Wireframing':['wireframes','wireframe'], 'Prototyping':['prototypes','prototype'], 'User research':['UX research','usability testing'],
  'UI design':['user interface design'], 'UX design':['user experience design'], 'Design systems':['design system'],
  'Machine learning':['ML'], 'Recruiting':['recruitment'], 'Financial modeling':['financial modelling'],
  'Roadmapping':['roadmap','roadmaps'], 'Cloud systems':['cloud computing'], 'Software development':['software engineering'],
  'Campaigns':['campaign'], 'Software testing':['manual testing'], 'C++':['cpp'], 'C#':['csharp'],
};
// Each entry points to the employer page describing the practice and the
// recruiting address. Per-contact sources override the practice source.
function company(name,mark,color,industry,location,source,practices,inbox,extra={}) {
  return {name,mark,color,industry,location,source,practices,
    contacts:inbox ? [{kind:'Shared recruiting inbox',email:inbox}] : [],...extra};
}
const practice = (work,skills='')=>({work,skills:skills.split('|').filter(Boolean)});
export const companies = [
  company('Quantzig','Q','#5039b6','Analytics consulting','Bengaluru, India','https://www.quantzig.com/careers/',{
    data:practice('business intelligence and client dashboards','SQL|Power BI|Tableau|Dashboards|Python|DAX|Data visualization'),
    software:practice('web development for analytics applications','JavaScript|APIs|HTML|CSS')
  },'recruitment@quantzig.com'),
  company('Analytix Data','A','#11796e','Data & business intelligence','Jaipur & Delhi, India','https://www.analytixdata.com/careers',{
    data:practice('dashboard development and BI consulting','Power BI|Tableau|Dashboards|Python'),
    software:practice('Python development for data pipelines','Python'),
    hr:practice('workforce analytics','HR analytics')
  },'careers@analytixdata.com'),
  company('B2K Analytics','B₂','#243e71','Financial research','Bengaluru, India','https://www.b2kanalytics.com/Pages/Pages/Career',{
    data:practice('quantitative analysis of financial data','Python|Statistics|Excel'),
    finance:practice('financial forecasting and credit assessment','Financial modeling|Valuation|Credit analysis|Forecasting|Financial analysis'),
    sales:practice('business development for research and consulting','Sales|Lead generation')
  },null,{contacts:[{kind:'Shared recruiting inbox',email:'talent@b2kanalytics.com'},{kind:'Shared internship inbox',email:'intern@b2kanalytics.com'}]}),
  company('Sonexa Technologies','S','#1b63af','Software services','Pune, India','https://www.sonexatech.com/careers',{
    software:practice('MERN-stack applications and enterprise APIs','React|Node.js|JavaScript|APIs|Cloud systems'),
    ml:practice('AI and machine learning','Machine learning'),design:practice('interface and experience design','UI design|UX design'),
    qa:practice('software testing and quality assurance','Software testing|Test automation'),
    cloud:practice('cloud infrastructure and DevOps','Cloud systems|DevOps'),sales:practice('technology business development')
  },'career@sonexatech.com'),
  company('Depex Technologies','D','#bc4b2f','Software engineering','Noida & Bengaluru, India','https://depextechnologies.com/career/',{
    software:practice('enterprise software and web applications','React|C#|APIs|Software development'),
    ml:practice('machine learning and generative AI','Machine learning|Python'),
    cloud:practice('cloud integration and DevOps','AWS|DevOps|Cloud systems')
  },'hr@depextechnologies.com'),
  company('Arvato Systems','a','#1f586f','IT consulting','Germany','https://www.arvato-systems.com/career',{
    software:practice('Java and full-stack development','Java|Software development'),design:practice('user experience consulting','UX design'),
    cloud:practice('cloud architecture and infrastructure','Cloud systems'),ml:practice('artificial intelligence consulting')
  },null,{contacts:[{name:'Stefan Felix',role:'Talent Acquisition Expert',kind:'Named recruiter'},{kind:'Shared recruiting inbox',email:'karriere@arvato-systems.de'}]}),
  company('Studio iQ','iQ','#653293','Creative studio','Navi Mumbai, India','https://studioiq.in/careers',{
    design:practice('digital interface and experience design','UI design|UX design'),creative:practice('visual design and motion production','Graphic design|Motion graphics'),
    marketing:practice('campaigns, media planning and digital content','Performance marketing|Copywriting|Social media|Campaigns'),sales:practice('creative account management','Account management')
  },'careers@studioiq.in'),
  company('BrandBuzz Advertising','bb','#9a3851','Advertising','Pune, India','https://www.brandbuzzadvertising.com/careers',{
    marketing:practice('paid media and content campaigns','SEO|Google Ads|Social media|Content marketing|Performance marketing|Campaigns'),
    creative:practice('graphic design and brand identity','Graphic design|Branding'),sales:practice('business development and client servicing','Sales|Client servicing'),hr:practice('HR operations for agency teams')
  },'careers@brandbuzzadvertising.com'),
  company('Finiteloop','∞','#374151','Technology & design','Bengaluru, India','https://finiteloop.ai/careers',{
    design:practice('research-led design for enterprise products','Figma|User research|UX design'),ml:practice('production machine learning systems','Machine learning')
  },null),
  company('Vaelix','V','#3a6197','Digital products','India','https://www.vaelix.in/careers/ui-ux-designer',{
    design:practice('web and mobile interface design','Prototyping|Figma|Design systems|Wireframing|UI design')
  },'careers@vaelix.in'),
  company('SAVR','S','#7b3fc1','Financial technology','Stockholm & Halmstad, Sweden','https://career.savr.com/jobs/1644614-open-application',{
    product:practice('product development for an investment platform'),design:practice('digital product design for investors'),finance:practice('finance at an investment platform'),software:practice('backend and platform engineering')
  },null,{contacts:[{name:'Karin Olander',role:'Talent Acquisition Specialist',kind:'Named recruiter',source:'https://career.savr.com/people/4053340-karin-olander'}]}),
  company('Konecranes','K','#ad332a','Industrial technology','Hyvinkää, Finland','https://konecranes.careers/job/xdm-specialist-in-hyvinkaeae-finland-jid-2476',{
    software:practice('development and integration of master data systems')
  },null,{contacts:[{name:'Mihaela Ban',role:'Talent Acquisition Specialist',kind:'Recruiter work email',email:'mihaela.ban@konecranes.com',note:'Listed for recruitment questions on a past xDM role. Applications used the company portal.'}]}),
  company('Appmatics','am','#125d94','Software quality assurance','Cologne, Germany','https://www.appmatics.com/en/vacancies',{
    qa:practice('quality assurance for digital products','Software testing')
  },'jobs@appmatics.de'),
  company('HAGER','H','#34516e','Executive search','Frankfurt, Germany','https://hager-consulting.com/en/careers-at-hager/jobs-at-hager/',{
    hr:practice('executive search and talent acquisition','Recruiting|Sourcing')
  },'career@hager-consulting.com')
];
export const exampleText = 'Data analyst intern\nBuilt Power BI dashboards using SQL to compare sales across regions.\nAnalyzed financial data in Python during a summer internship.';


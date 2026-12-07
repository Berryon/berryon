export type EnterpriseLocale = "en" | "zh-CN";

export interface EnterpriseCopy {
  seoTitle: string;
  seoDescription: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  primaryCta: string;
  secondaryCta: string;
  capabilitiesAriaLabel: string;
  cards: readonly {
    title: string;
    description: string;
    bullets: readonly string[];
  }[];
  licensingMatrix: {
    eyebrow: string;
    title: string;
    description: string;
    headers: readonly [string, string, string];
    rows: readonly (readonly [string, string, string])[];
  };
  briefBuilder: {
    eyebrow: string;
    title: string;
    description: string;
    companyLabel: string;
    companyPlaceholder: string;
    emailLabel: string;
    emailPlaceholder: string;
    deploymentLabel: string;
    deploymentOptions: readonly { label: string; value: string }[];
    seatTierLabel: string;
    seatTierOptions: readonly { label: string; value: string }[];
    notesLabel: string;
    notesPlaceholder: string;
    previewTitle: string;
    copyButton: string;
    copiedButton: string;
    mailtoButton: string;
    directNote: string;
    briefHeader: string;
    briefFields: {
      organization: string;
      email: string;
      deployment: string;
      seats: string;
      notes: string;
    };
    notProvided: string;
    defaultNotes: string;
    emailSubjectPrefix: string;
  };
  faqTitle: string;
  faqs: readonly { question: string; answer: string }[];
}

export const enterpriseCopy: Record<EnterpriseLocale, EnterpriseCopy> = {
  en: {
    seoTitle: "Enterprise Commercial License & Private VPC Deployment | Berryon",
    seoDescription:
      "AGPL-3.0-only commercial exemption, white-label and proprietary fork rights, single-tenant or private VPC deployment, scoped Enterprise Commercial & Managed VPC add-on modules (SSO/SAML, RBAC, audit log exports), and direct procurement for Berryon.",
    eyebrow: "ENTERPRISE & COMMERCIAL LICENSING",
    title: "Commercial rights and private VPC deployments, built on the open-source core.",
    subtitle:
      "Run Berryon under AGPL-3.0-only for open self-hosting, or license a commercial exemption from DUMBOTECH LTD for proprietary internal forks, white-label studio deployments, private VPC support, and scoped Enterprise Commercial & Managed VPC add-on modules (SSO/SAML, RBAC, and audit log exports).",
    primaryCta: "Build Deployment Brief",
    secondaryCta: "Compare Cloud vs. Self-Host Pricing",
    capabilitiesAriaLabel: "Enterprise capabilities",
    cards: [
      {
        title: "AGPL-3.0 Commercial Exemption",
        description:
          "Ship closed-source modifications or embed Berryon inside proprietary creative pipelines without AGPL-3.0-only source-disclosure obligations.",
        bullets: [
          "Proprietary fork and internal customization rights",
          "Optional white-label branding for studio and agency portals",
          "Covers both Infinite Design Canvas and Node Flow Canvas",
        ],
      },
      {
        title: "Single-Tenant & Private VPC",
        description:
          "Deploy inside your AWS, GCP, Azure, or on-premise Kubernetes/Docker environment with your own PostgreSQL and S3-compatible object storage.",
        bullets: [
          "Project records and generated assets stay in your own PostgreSQL and S3/RustFS storage without passing through Berryon Cloud servers",
          "Model inference prompts go directly to your configured upstream BYOK providers (APIMart, fal.ai, or Anthropic)",
          "Deployment architecture review and upgrade guidance",
        ],
      },
      {
        title: "Security, Identity & Procurement",
        description:
          "Governance controls scoped and delivered as Enterprise Commercial & Managed VPC add-on modules (not shipped in the default community self-host edition).",
        bullets: [
          "SSO/SAML integration and role-based access control (RBAC) (Enterprise Commercial & Managed VPC add-on)",
          "Workspace and generation audit log exports (Enterprise Commercial & Managed VPC add-on)",
          "Custom SLA terms, DPA, and invoice / PO procurement",
        ],
      },
    ],
    licensingMatrix: {
      eyebrow: "LICENSING COMPARISON",
      title: "AGPL-3.0 Community vs. Commercial Enterprise License",
      description:
        "Both editions run the same dual-canvas architecture. Choose based on whether you keep modifications open under AGPL-3.0-only or require proprietary distribution, commercial add-on modules, and enterprise support.",
      headers: ["Capability", "AGPL-3.0 Open Source", "Enterprise Commercial"],
      rows: [
        ["Source license", "GNU AGPL-3.0-only", "Commercial exemption from DUMBOTECH LTD"],
        [
          "Proprietary / closed-source modifications",
          "Source disclosure required under AGPL-3.0-only",
          "Permitted (internal or white-label scope per contract)",
        ],
        [
          "BYOK model routing (APIMart / fal.ai)",
          "$0 Berryon platform fee",
          "$0 Berryon platform fee + contracted vendor routing",
        ],
        [
          "Infrastructure & data storage",
          "Self-hosted Docker Compose / customer Postgres & RustFS (S3)",
          "Single-tenant VPC, private registry, or on-prem",
        ],
        [
          "Identity & governance",
          "Standard Better Auth + OAuth",
          "Scoped Enterprise Commercial & Managed VPC add-on modules (SSO/SAML, RBAC, audit log exports)",
        ],
        [
          "Support & procurement",
          "Community GitHub issues",
          "Custom SLA, DPA, security questionnaire & invoicing",
        ],
      ],
    },
    briefBuilder: {
      eyebrow: "DIRECT PROCUREMENT & BRIEFING",
      title: "Prepare a structured enterprise inquiry",
      description:
        "Fill in your deployment parameters to generate a copyable brief and pre-filled email to support@berryon.ai. The form submits nothing on its own. You review the brief and send it yourself.",
      companyLabel: "Organization / Studio",
      companyPlaceholder: "Acme Creative Studio",
      emailLabel: "Work email",
      emailPlaceholder: "procurement@acme.example",
      deploymentLabel: "Target deployment",
      deploymentOptions: [
        { label: "Private VPC (AWS / GCP / Azure)", value: "private-vpc" },
        { label: "On-premise / Air-gapped Docker", value: "on-prem" },
        { label: "Single-tenant Managed by Berryon", value: "single-tenant-managed" },
        { label: "Commercial License Only (Self-managed)", value: "license-only" },
      ],
      seatTierLabel: "Seats",
      seatTierOptions: [
        { label: "10–50 creators / engineers", value: "10-50" },
        { label: "51–250 creators / engineers", value: "51-250" },
        { label: "250+ enterprise organization", value: "250+" },
      ],
      notesLabel: "Primary needs & notes (SSO/SAML add-on, white-label, SLA, BYOK vendors)",
      notesPlaceholder:
        "e.g. Okta SAML add-on module, custom fork rights for internal packaging pipeline, APIMart + fal.ai BYOK.",
      previewTitle: "Generated Deployment Brief",
      copyButton: "Copy Brief",
      copiedButton: "Copied",
      mailtoButton: "Open Email to support@berryon.ai",
      directNote:
        "Direct licensing & procurement desk: support@berryon.ai (DUMBOTECH LTD, London, UK).",
      briefHeader: "Berryon Enterprise License & Deployment Brief",
      briefFields: {
        organization: "Organization",
        email: "Work Email",
        deployment: "Target deployment",
        seats: "Seats",
        notes: "Notes",
      },
      notProvided: "(not provided)",
      defaultNotes: "(standard commercial license / VPC inquiry)",
      emailSubjectPrefix: "Berryon Enterprise Inquiry",
    },
    faqTitle: "Enterprise licensing FAQ",
    faqs: [
      {
        question: "When do we need a Commercial License instead of AGPL-3.0?",
        answer:
          "If you run unmodified Berryon internally or keep your network-facing modifications open under GNU AGPL-3.0-only, no commercial license is required. If you modify Berryon and want to keep those changes proprietary, rebrand/white-label the product for clients, or include Berryon in a commercial closed-source offering, you need a commercial license exemption from DUMBOTECH LTD.",
      },
      {
        question:
          "Are SSO/SAML, RBAC, and audit log exports included in the open-source self-host edition?",
        answer:
          "No. The default AGPL-3.0 open-source self-host stack includes standard Better Auth and OAuth sign-in. SSO/SAML, RBAC, and workspace/generation audit log exports are scoped and delivered as Enterprise Commercial & Managed VPC add-on modules.",
      },
      {
        question: "Does Berryon charge per-generation markups in Self-Host or Enterprise VPC mode?",
        answer:
          "No. In Self-Host BYOK and Private VPC deployments, Berryon charges $0 platform markup on model inference. Project records and generated assets stay in your own PostgreSQL and S3/RustFS storage and never pass through Berryon Cloud servers. Model inference prompts go directly to your configured upstream providers (APIMart, fal.ai, or Anthropic).",
      },
      {
        question: "How is procurement handled?",
        answer:
          "Commercial licenses and VPC support agreements are contracted directly with DUMBOTECH LTD via annual invoicing or purchase order, with optional Data Processing Addendum (DPA) and custom SLA terms.",
      },
    ],
  },
  "zh-CN": {
    seoTitle: "企业商业授权与私有化 VPC 部署 | Berryon",
    seoDescription:
      "Berryon AGPL-3.0-only 商业豁免授权、白标与闭源二次开发权利、单租户 / 私有 VPC 部署、企业商业版与托管 VPC 扩展模块（SSO/SAML、RBAC、审计日志导出）及企业直接采购支持。",
    eyebrow: "企业商业授权与私有部署",
    title: "基于开源双画布核心的商业授权与私有 VPC 部署。",
    subtitle:
      "开源自托管可依据 AGPL-3.0-only 协议免费运行；如需闭源二次开发、白标交付、私有化 VPC 支持，或采购作为企业商业版与托管 VPC 扩展模块交付的 SSO/SAML、RBAC 与审计日志能力，可向 DUMBOTECH LTD 申请商业授权。",
    primaryCta: "生成部署需求简报",
    secondaryCta: "查看 Cloud 与自托管价格对比",
    capabilitiesAriaLabel: "企业版核心能力",
    cards: [
      {
        title: "AGPL-3.0 商业豁免授权",
        description:
          "允许团队在不触发 AGPL-3.0-only 网络源码公开义务的前提下进行闭源改造、内部系统集成或白标交付。",
        bullets: [
          "闭源 Fork 与企业内部深度定制权利",
          "面向工作室或客户交付的可选白标品牌权利",
          "完整覆盖无限设计画布与节点工作流画布",
        ],
      },
      {
        title: "单租户与私有 VPC 部署",
        description:
          "部署在企业自有 AWS、GCP、阿里云、Azure 或本地 Docker/Kubernetes 环境，对接自有 PostgreSQL 与 S3 兼容存储。",
        bullets: [
          "项目记录与生成素材均保留在客户自有的 PostgreSQL 与 S3/RustFS 存储中，不经过 Berryon Cloud 服务器",
          "模型推理提示词由部署实例直接发送至您配置的上游模型供应商（APIMart、fal.ai 或 Anthropic）",
          "提供部署架构评审与版本升级指导",
        ],
      },
      {
        title: "安全合规、身份与采购流程",
        description:
          "面向信息安全审计与企业财务采购的扩展交付能力，作为企业商业版与托管 VPC 扩展模块按需交付（未包含在默认开源自托管基础版中）。",
        bullets: [
          "SSO/SAML 单点登录与基于角色的访问控制（RBAC）（企业商业版与托管 VPC 扩展模块）",
          "工作区操作与生成任务审计日志导出（企业商业版与托管 VPC 扩展模块）",
          "支持定制 SLA、DPA 数据处理协议及对公发票 / PO 采购",
        ],
      },
    ],
    licensingMatrix: {
      eyebrow: "授权版本对比",
      title: "AGPL-3.0 开源版 vs 企业商业授权版",
      description:
        "两个版本采用相同的双画布核心代码架构；可根据团队是否保持修改开源或需要闭源分发、企业商业扩展模块与 SLA 来选择。",
      headers: ["能力项", "AGPL-3.0 开源版", "企业商业授权版"],
      rows: [
        ["开源/商业许可", "GNU AGPL-3.0-only", "DUMBOTECH LTD 出具商业豁免许可"],
        [
          "闭源二次开发 / 内部修改不公开",
          "受 AGPL-3.0-only 源码公开条款约束",
          "合同约定范围内允许闭源与白标",
        ],
        ["BYOK 模型路由 (APIMart / fal.ai)", "$0 平台抽成", "$0 平台抽成 + 企业自持供应商结算"],
        [
          "部署基础设施与数据驻留",
          "自托管 Docker Compose / 自有 Postgres 与 RustFS (S3)",
          "单租户 VPC、私有镜像仓库或本地机房",
        ],
        [
          "身份认证与治理",
          "标准 Better Auth + OAuth",
          "企业商业版与托管 VPC 扩展模块（按需交付 SSO/SAML、RBAC 与审计日志导出）",
        ],
        ["技术支持与采购", "GitHub 社区 Issue", "定制 SLA、DPA、安全问卷与对公采购"],
      ],
    },
    briefBuilder: {
      eyebrow: "直接采购与需求简报",
      title: "生成结构化企业部署需求",
      description:
        "填写部署方式与团队规模，生成可一键复制的需求简报并呼出邮件草稿发送至 support@berryon.ai，所有信息由您自行核对后发送。",
      companyLabel: "公司 / 工作室名称",
      companyPlaceholder: "示例创意工作室",
      emailLabel: "工作邮箱",
      emailPlaceholder: "procurement@company.example",
      deploymentLabel: "目标部署方式",
      deploymentOptions: [
        { label: "私有 VPC（AWS / GCP / Azure / 自有云）", value: "private-vpc" },
        { label: "本地机房 / 隔离环境 Docker", value: "on-prem" },
        { label: "Berryon 托管单租户专享实例", value: "single-tenant-managed" },
        { label: "仅采购商业豁免授权（自行运维）", value: "license-only" },
      ],
      seatTierLabel: "席位规模",
      seatTierOptions: [
        { label: "10–50 名创作者 / 工程师", value: "10-50" },
        { label: "51–250 名创作者 / 工程师", value: "51-250" },
        { label: "250+ 企业级规模", value: "250+" },
      ],
      notesLabel: "核心需求与补充说明（SSO/SAML 扩展模块、白标、SLA、BYOK 供应商）",
      notesPlaceholder:
        "例如：需要 Okta SAML 扩展模块、内部包装设计系统闭源改造授权，以及 APIMart + fal.ai BYOK 接入。",
      previewTitle: "已生成的部署简报预览",
      copyButton: "复制简报",
      copiedButton: "已复制",
      mailtoButton: "发送邮件至 support@berryon.ai",
      directNote:
        "企业授权与商务采购邮箱：support@berryon.ai（运营主体：DUMBOTECH LTD，英国伦敦）。",
      briefHeader: "Berryon 企业商业授权与部署需求简报",
      briefFields: {
        organization: "组织 / 公司",
        email: "工作邮箱",
        deployment: "目标部署方式",
        seats: "席位规模",
        notes: "核心需求与补充说明",
      },
      notProvided: "（未填写）",
      defaultNotes: "（标准商业授权 / 私有化 VPC 咨询）",
      emailSubjectPrefix: "Berryon 企业授权与部署咨询",
    },
    faqTitle: "企业授权常见问题",
    faqs: [
      {
        question: "什么时候需要采购商业授权，而不是直接使用 AGPL-3.0？",
        answer:
          "如果贵团队仅运行未修改的开源版本，或愿意按 GNU AGPL-3.0-only 协议向网络用户公开修改后的源码，则无需商业授权。如果希望保留私有闭源修改、向客户进行白标交付，或将 Berryon 纳入闭源商业产品，则需要向 DUMBOTECH LTD 获取商业授权豁免。",
      },
      {
        question: "SSO/SAML、RBAC 和审计日志导出是否包含在默认开源自托管版中？",
        answer:
          "不包含。默认 AGPL-3.0 开源自托管版本提供标准的 Better Auth 与 OAuth 登录。SSO/SAML、RBAC 及工作区/生成审计日志导出均作为企业商业版与托管 VPC 扩展模块按需交付。",
      },
      {
        question: "自托管或企业私有 VPC 部署时，Berryon 会按生成次数抽成或中转数据吗？",
        answer:
          "不会。自托管 BYOK 与私有 VPC 部署模式下，Berryon 对模型推理收取 $0 平台费；项目记录与生成素材均保存在您自有的 PostgreSQL 与 S3/RustFS 存储中，不经过 Berryon Cloud 服务器，而模型推理提示词则直接发送至您配置的上游模型供应商（APIMart、fal.ai 或 Anthropic）。",
      },
      {
        question: "企业采购如何签约与付款？",
        answer:
          "商业授权与私有化支持合同直接与 DUMBOTECH LTD 签署，支持年度发票 / PO 采购，并可按需提供 DPA 数据处理协议与定制 SLA 条款。",
      },
    ],
  },
};

export type EnterpriseLocale = "en" | "zh-CN";

export interface EnterpriseCopy {
  seoTitle: string;
  seoDescription: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  primaryCta: string;
  secondaryCta: string;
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
  };
  faqTitle: string;
  faqs: readonly { question: string; answer: string }[];
}

export const enterpriseCopy: Record<EnterpriseLocale, EnterpriseCopy> = {
  en: {
    seoTitle: "Enterprise Commercial License & Private VPC Deployment | Berryon",
    seoDescription:
      "Commercial AGPL-3.0 exemption, white-label and proprietary fork rights, single-tenant or VPC deployment, SSO/SAML, RBAC, audit logs, and direct procurement for Berryon.",
    eyebrow: "ENTERPRISE & COMMERCIAL LICENSING",
    title: "Commercial rights and private VPC deployments, built on the open-source core.",
    subtitle:
      "Run Berryon under AGPL-3.0 for open self-hosting, or license a commercial exemption from DUMBOTECH LTD for proprietary internal forks, white-label studio deployments, SSO/SAML, RBAC, and private VPC support.",
    primaryCta: "Build Deployment Brief",
    secondaryCta: "Compare Cloud vs. Self-Host Pricing",
    cards: [
      {
        title: "AGPL-3.0 Commercial Exemption",
        description:
          "Ship closed-source modifications or embed Berryon inside proprietary creative pipelines without AGPL-3.0 source-disclosure obligations.",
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
          "Zero media egress to Berryon Cloud servers",
          "BYOK routing to your contracted APIMart, fal.ai, or Anthropic accounts",
          "Deployment architecture review and upgrade guidance",
        ],
      },
      {
        title: "Security, Identity & Procurement",
        description:
          "Controls structured for legal, infosec, and finance review without custom SaaS lock-in.",
        bullets: [
          "SSO/SAML integration and role-based access control (RBAC)",
          "Workspace and generation audit log exports",
          "Custom SLA terms, DPA, and invoice / PO procurement",
        ],
      },
    ],
    licensingMatrix: {
      eyebrow: "LICENSING COMPARISON",
      title: "AGPL-3.0 Community vs. Commercial Enterprise License",
      description:
        "Both editions run the same dual-canvas architecture. Choose based on whether you keep modifications open under AGPL-3.0 or require proprietary distribution and enterprise support.",
      headers: ["Capability", "AGPL-3.0 Open Source", "Enterprise Commercial"],
      rows: [
        ["Source license", "GNU AGPL-3.0", "Commercial exemption from DUMBOTECH LTD"],
        [
          "Proprietary / closed-source modifications",
          "Source disclosure required under AGPL-3.0",
          "Permitted (internal or white-label scope per contract)",
        ],
        [
          "BYOK model routing (APIMart / fal.ai)",
          "$0 Berryon platform fee",
          "$0 Berryon platform fee + contracted vendor routing",
        ],
        [
          "Infrastructure",
          "Self-hosted Docker Compose / Postgres / MinIO",
          "Single-tenant VPC, private registry, or on-prem",
        ],
        [
          "Identity & governance",
          "Standard Better Auth + OAuth",
          "SSO/SAML, RBAC, and audit log exports",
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
        "Fill in your deployment parameters to generate a copyable brief and pre-filled email to support@berryon.ai. No unverified auto-submissions—you review and send directly.",
      companyLabel: "Organization / Studio",
      companyPlaceholder: "Acme Creative Studio",
      emailLabel: "Work email",
      emailPlaceholder: "procurement@acme.example",
      deploymentLabel: "Deployment topology",
      deploymentOptions: [
        { label: "Private VPC (AWS / GCP / Azure)", value: "private-vpc" },
        { label: "On-premise / Air-gapped Docker", value: "on-prem" },
        { label: "Single-tenant Managed by Berryon", value: "single-tenant-managed" },
        { label: "Commercial License Only (Self-managed)", value: "license-only" },
      ],
      seatTierLabel: "Expected team size",
      seatTierOptions: [
        { label: "10–50 creators / engineers", value: "10-50" },
        { label: "51–250 creators / engineers", value: "51-250" },
        { label: "250+ enterprise organization", value: "250+" },
      ],
      notesLabel: "Requirements (SSO/SAML, white-label, SLA, BYOK vendors)",
      notesPlaceholder:
        "e.g. Okta SAML, custom fork rights for internal packaging pipeline, APIMart + fal.ai BYOK.",
      previewTitle: "Generated Deployment Brief",
      copyButton: "Copy Brief",
      copiedButton: "Copied",
      mailtoButton: "Open Email to support@berryon.ai",
      directNote:
        "Direct licensing & procurement desk: support@berryon.ai (DUMBOTECH LTD, London, UK).",
    },
    faqTitle: "Enterprise licensing FAQ",
    faqs: [
      {
        question: "When do we need a Commercial License instead of AGPL-3.0?",
        answer:
          "If you run unmodified Berryon internally or keep your network-facing modifications open under GNU AGPL-3.0, no commercial license is required. If you modify Berryon and want to keep those changes proprietary, rebrand/white-label the product for clients, or include Berryon in a commercial closed-source offering, you need a commercial license exemption from DUMBOTECH LTD.",
      },
      {
        question: "Does Berryon charge per-generation markups in Self-Host or Enterprise VPC mode?",
        answer:
          "No. In Self-Host BYOK and Private VPC deployments, Berryon charges $0 platform markup on model inference—you connect your own APIMart, fal.ai, or Anthropic API keys and pay your upstream providers directly.",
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
      "Berryon AGPL-3.0 商业豁免授权、白标与闭源二次开发权利、单租户 / 私有 VPC 部署、SSO/SAML、RBAC、审计日志与企业直接采购支持。",
    eyebrow: "企业商业授权与私有部署",
    title: "基于开源双画布核心的商业授权与私有 VPC 部署。",
    subtitle:
      "开源自托管可依据 AGPL-3.0 协议免费运行；如需闭源二次开发、白标交付、SSO/SAML 身份集成、RBAC 权限管控或私有化 VPC 支持，可向 DUMBOTECH LTD 采购商业授权。",
    primaryCta: "生成部署需求简报",
    secondaryCta: "查看 Cloud 与自托管价格对比",
    cards: [
      {
        title: "AGPL-3.0 商业豁免授权",
        description:
          "允许团队在不触发 AGPL-3.0 网络源码公开义务的前提下进行闭源改造、内部系统集成或白标交付。",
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
          "生成素材与提示词数据不出企业内网",
          "BYOK 直连企业自持的 APIMart、fal.ai 与 Anthropic 账号",
          "提供部署架构评审与版本升级指导",
        ],
      },
      {
        title: "安全合规、身份与采购流程",
        description: "面向信息安全审计与企业财务采购的标准化交付支持，无强制云端锁定。",
        bullets: [
          "支持 SSO/SAML 单点登录与基于角色的访问控制（RBAC）",
          "支持工作区操作与生成任务审计日志导出",
          "支持定制 SLA、DPA 数据处理协议及对公发票 / PO 采购",
        ],
      },
    ],
    licensingMatrix: {
      eyebrow: "授权版本对比",
      title: "AGPL-3.0 开源版 vs 企业商业授权版",
      description:
        "两个版本采用相同的双画布核心代码架构；可根据团队是否保持修改开源或需要闭源分发与企业 SLA 来选择。",
      headers: ["能力项", "AGPL-3.0 开源版", "企业商业授权版"],
      rows: [
        ["开源/商业许可", "GNU AGPL-3.0", "DUMBOTECH LTD 出具商业豁免许可"],
        [
          "闭源二次开发 / 内部修改不公开",
          "受 AGPL-3.0 源码公开条款约束",
          "合同约定范围内允许闭源与白标",
        ],
        ["BYOK 模型路由 (APIMart / fal.ai)", "$0 平台抽成", "$0 平台抽成 + 企业自持供应商结算"],
        [
          "部署基础设施",
          "自托管 Docker Compose / Postgres / MinIO",
          "单租户 VPC、私有镜像仓库或本地机房",
        ],
        ["身份认证与治理", "标准 Better Auth + OAuth", "SSO/SAML、RBAC 与审计日志导出"],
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
      deploymentLabel: "期望部署架构",
      deploymentOptions: [
        { label: "私有 VPC（AWS / GCP / Azure / 自有云）", value: "private-vpc" },
        { label: "本地机房 / 隔离环境 Docker", value: "on-prem" },
        { label: "Berryon 托管单租户专享实例", value: "single-tenant-managed" },
        { label: "仅采购商业豁免授权（自行运维）", value: "license-only" },
      ],
      seatTierLabel: "预计团队规模",
      seatTierOptions: [
        { label: "10–50 名创作者 / 工程师", value: "10-50" },
        { label: "51–250 名创作者 / 工程师", value: "51-250" },
        { label: "250+ 企业级规模", value: "250+" },
      ],
      notesLabel: "补充需求（SSO/SAML、白标、SLA、BYOK 供应商）",
      notesPlaceholder:
        "例如：需要 Okta SAML 登录、内部包装设计系统闭源改造授权，以及 APIMart + fal.ai BYOK 接入。",
      previewTitle: "已生成的部署简报预览",
      copyButton: "复制简报",
      copiedButton: "已复制",
      mailtoButton: "发送邮件至 support@berryon.ai",
      directNote:
        "企业授权与商务采购邮箱：support@berryon.ai（运营主体：DUMBOTECH LTD，英国伦敦）。",
    },
    faqTitle: "企业授权常见问题",
    faqs: [
      {
        question: "什么时候需要采购商业授权，而不是直接使用 AGPL-3.0？",
        answer:
          "如果贵团队仅运行未修改的开源版本，或愿意按 GNU AGPL-3.0 协议向网络用户公开修改后的源码，则无需商业授权。如果希望保留私有闭源修改、向客户进行白标交付，或将 Berryon 纳入闭源商业产品，则需要向 DUMBOTECH LTD 获取商业授权豁免。",
      },
      {
        question: "自托管或企业私有 VPC 部署时，Berryon 会按生成次数抽成吗？",
        answer:
          "不会。自托管 BYOK 与私有 VPC 部署模式下，Berryon 对模型推理收取 $0 平台费，您直接使用自有 APIMart、fal.ai 或 Anthropic 密钥与上游供应商结算。",
      },
      {
        question: "企业采购如何签约与付款？",
        answer:
          "商业授权与私有化支持合同直接与 DUMBOTECH LTD 签署，支持年度发票 / PO 采购，并可按需提供 DPA 数据处理协议与定制 SLA 条款。",
      },
    ],
  },
};

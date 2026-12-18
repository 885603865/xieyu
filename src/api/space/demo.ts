import { dateOf, offset, type Entry, type Activity, type Revision, type Task } from '../../data'
type LocalOwner = { userId: string; email: string; fullName: string }

export function starter(user: LocalOwner, now = Date.now()) {
  const today = dateOf(now)
  const ago = (minutes: number) => now - 60000 * minutes
  const day = (d: number) => offset(today, d)
  const entries: Entry[] = [],
    pages: Revision[] = [],
    events: Activity[] = []
  const base = (id: string, minutes = 1440 * 8) => ({ id, rev: 1, at: ago(minutes), demo: true })
  entries.push({ ...base('space'), demo: false, kind: 'space', name: '我的团队' })
  const me = 'owner'
  entries.push({
    ...base(me),
    demo: false,
    kind: 'member',
    name: (user.fullName || '空间管理员').slice(0, 32),
    title: '项目负责人',
    admin: true,
    email: user.email.toLowerCase(),
    account: user.userId,
    pins: ['p0', 'p1', 'p2', 'p3'],
    read: 0,
    avatar: 0,
  })
  ;[
    ['林知夏', '产品经理'],
    ['陈浩', '前端开发'],
    ['苏晴', '视觉设计师'],
    ['周远', '运营策划'],
    ['陆川', '后端开发'],
  ].forEach(([name, title], i) =>
    entries.push({
      ...base('m' + i),
      kind: 'member',
      name,
      title,
      admin: false,
      email: '',
      pins: [],
      read: 0,
      avatar: i + 1,
    }),
  )
  const info = [
    ['官网改版', '梳理官网信息架构，更新品牌展示、产品详情和移动端体验。', me, 12],
    ['移动端 V2.0', '重构产品首页和新手引导流程，完成第二版的研发与测试。', 'm0', 22],
    ['品牌视觉升级', '统一品牌标识、配色、字体和多端应用规范。', 'm2', 17],
    ['用户增长计划', '跟踪用户留存，验证新用户触达和内容渠道的效果。', 'm3', 30],
  ] as const
  info.forEach(([name, desc, lead, due], i) =>
    entries.push({
      ...base('p' + i, 14000 + i * 90),
      kind: 'project',
      name,
      desc,
      lead,
      due: day(due),
      color: i,
      status: '进行中',
    }),
  )
  const plans: [string, number, number, Task['priority'], string][] = [
    ['完成官网首页高保真设计', 0, 0, '高', '确认首屏布局、品牌色及导航交互，补齐移动端适配稿。'],
    ['评审移动端交互原型', 1, 0, '高', '重点检查登录、搜索和个人中心的使用流程。'],
    ['整理品牌视觉规范初稿', 2, 0, '中', '统一色板及字体层级，补充深色背景下的标志示例。'],
    ['制定新用户增长方案', 3, 1, '中', '规划首周触达内容及每个环节的转化指标。'],
    ['确认产品详情页文案', 0, 2, '低', '和产品团队核对功能说明和上线日期。'],
    ['梳理版本发布清单', 1, 4, '低', '收集开发自测结果和回归测试记录。'],
    ['准备品牌发布素材', 2, 5, '中', '整理品牌发布的社交媒体分享图及配文。'],
    ['复盘本月转化数据', 3, 7, '无', '汇总不同渠道的转化成本和留存表现。'],
  ]
  plans.forEach(([name, p, due, priority, desc], i) =>
    entries.push({
      ...base('t' + i, 120 + i * 100),
      kind: 'task',
      name,
      project: 'p' + p,
      desc,
      assignee: me,
      priority,
      status: i < 2 ? '进行中' : '待开始',
      due: day(due),
      doc: ['d0', 'd1', 'd2', 'd3'][p],
    }),
  )
  const done = [
    [
      '梳理官网信息架构',
      '确定页面风格方向',
      '完成竞品分析',
      '搭建前端工程',
      '完成首页线框图',
      '输出官网交互原型',
    ],
    ['整理用户访谈记录', '编写产品需求文档', '确认功能范围', '完成组件库搭建', '确定迭代排期'],
    ['整理品牌素材库', '完成标志草图', '确认品牌定位'],
    ['完成核心人群画像', '汇总首周留存数据', '梳理渠道成本', '优化注册流程'],
  ]
  const more = [
    [] as string[],
    ['对接消息接口'],
    ['设计社交媒体模板', '绘制图标与插画', '编写标志使用说明', '更新宣传手册', '输出多尺寸资源包'],
    ['设计活动落地页', '完善数据埋点', '跟踪渠道投放', '撰写社群运营计划'],
  ]
  done.forEach((names, p) =>
    names.forEach((name, i) => {
      const at = 30 + i * 730 + p * 87
      entries.push({
        ...base('f' + p + i, at),
        kind: 'task',
        name,
        project: 'p' + p,
        desc: '',
        assignee: i < 2 ? me : 'm' + ((p + i) % 5),
        priority: '中',
        status: '已完成',
        due: day(-Math.floor(at / 1440)),
        doneAt: ago(at),
        doc: '',
      })
    }),
  )
  more.forEach((names, p) =>
    names.forEach((name, i) =>
      entries.push({
        ...base('u' + p + i),
        kind: 'task',
        name,
        project: 'p' + p,
        desc: '',
        assignee: 'm' + ((p + i) % 5),
        priority: '中',
        status: i % 2 ? '待开始' : '进行中',
        due: day(i + 3),
        doc: '',
      }),
    ),
  )
  const notes = [
    [
      '官网改版需求文档',
      'm0',
      12,
      '## 设计目标\n让访客在首页找到核心产品、使用场景和咨询入口。首屏展示品牌主张与主打产品，移动端优先展示产品体验。\n\n## 页面范围\n- 首页与全局导航\n- 产品详情与客户案例\n- 关于我们和联系表单\n\n## 验收清单\n- [ ] 核对导航入口和表单校验\n- [ ] 检查手机与桌面布局\n- [ ] 组织设计走查，记录反馈',
    ],
    [
      '移动端 V2.0 迭代计划',
      'm1',
      52,
      '## 迭代范围\n本次迭代优化首页的信息层级，并缩短用户完成注册的步骤。\n\n## 开发排期\n- 第一周完成需求评审与原型确认\n- 第二周完成客户端开发与接口联调\n- 第三周进行回归测试和小范围试用\n\n## 发布前检查\n- [x] 整理需求清单\n- [ ] 验证登录与搜索\n- [ ] 确认上架物料',
    ],
    [
      '品牌视觉设计规范',
      'm2',
      137,
      '## 核心元素\n标志最小留白取图形高度的四分之一。深色背景使用反白版本。\n\n## 字体层级\n主标题使用 28 像素，次级标题 20 像素，常规正文 16 像素。\n\n## 交付内容\n- 标志矢量文件\n- 标准色与辅助色\n- 宣传物料和社交媒体模板',
    ],
    [
      '用户增长周会纪要',
      'm3',
      1580,
      '## 本周决议\n先在两个核心渠道试投，按首周有效激活成本比较效果。\n\n## 下周工作\n- 明确渠道识别规则\n- 完成新用户欢迎页和消息触达实验\n- 复盘次日及七日留存',
    ],
    [
      '团队协作手册',
      me,
      3100,
      '## 使用工作台\n在项目里创建任务，设置负责人、优先级和截止日期。进度由完成的任务数自动计算。\n\n## 一起写文档\n保存会生成历史版本。通过文档链接，已加入空间的同事可以打开最新内容并发表评论。\n\n## 邀请同事\n由管理员登记成员的登录邮箱，在成员详情中生成一次性邀请链接，单独发送给本人。',
    ],
  ] as const
  notes.forEach(([name, author, m, body], i) => {
    entries.push({
      ...base('d' + i, m),
      kind: 'doc',
      name,
      type: 'note',
      project: i < 4 ? 'p' + i : '',
      parent: '',
      author,
      editor: author,
      version: 1,
      size: new TextEncoder().encode(body).length,
    })
    pages.push({ doc: 'd' + i, version: 1, time: ago(m), editor: author, body })
  })
  entries.push({
    ...base('c1', 34),
    kind: 'comment',
    author: 'm2',
    target: 't0',
    body: '已更新首屏的配色方案，请确认移动端的留白。',
  })
  const event = (actor: string, action: string, target: string, min: number) =>
    events.push({
      seq: events.length + 1,
      actor,
      action,
      target,
      time: ago(min),
      title: (entries.find((t) => t.id === target) as Task).name,
      demo: 1,
    })
  event('m4', '完成了任务', 'f04', 2950)
  event('m3', '更新了文档', 'd3', 1580)
  event('m2', '更新了文档', 'd2', 137)
  event('m1', '更新了文档', 'd1', 52)
  event('m2', '评论了任务', 't0', 34)
  event('m0', '更新了文档', 'd0', 12)
  return { entries, pages, events }
}

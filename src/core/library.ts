export const gallery = (cols: number, images: string[]) =>
  '<div data-gallery="true" data-cols="' +
  cols +
  '">' +
  images.map((name) => '<img src="./images/' + name + '.jpg" alt="山林风景">').join('') +
  '</div>'

export const templates = [
  {
    name: '山野随笔',
    theme: 'jade',
    image: 'mist',
    category: '生活',
    title: '去山里，等一场雾散',
    body: `<p>清晨六点，湖面还盖着一层薄雾。我们把船停在岸边，等对面的杉树一棵一棵浮出来。</p>
    <img src="./images/mist.jpg" alt="雾中的杉树林">
    <h2>沿着湖岸，慢慢走</h2>
    <p>木栈道被露水打湿了，鞋底踩上去，发出很轻的吱呀声。拐过弯，山里的第一束光刚好落在脚边。</p>
    <blockquote><p>那天走得最慢的一段，后来记得最清楚。</p></blockquote>
    <h2>山的另一面</h2>
    <p>上午十点，雾散得差不多了。我们坐在一块平坦的石头上，分掉了背包里最后一只苹果。</p>
    ${gallery(2, ['ridge', 'lake'])}
    <aside data-callout="caption">左 · 云雾掠过山脊　　右 · 午后的湖水</aside>
    <p>回程的车上，朋友把拍下的照片一张张翻给我看。最后那张没对上焦，只有一片湖水的绿。我们都很喜欢。</p>`,
  },
  {
    name: '阅读札记',
    theme: 'paper',
    category: '阅读',
    title: '把书读慢一点',
    body: `<blockquote><p>一本好书，有时值得我们在同一页停很久。</p></blockquote><p>最近读书，我开始在手边留一张白纸。记下想追问的问题，也记下偶然想起的一个人。</p><h2>折角的那一页</h2><p>翻开旧书，先前画下的线已经淡了。当时没看懂的那句话，几年后才有了回声。</p><hr><h2>写给下次重读的自己</h2><p>合上书之前，在扉页记下今天的日期和天气。将来重读，也许会先想起这个下午。</p><aside data-callout="end">一页书单 · 第 01 期</aside>`,
  },
  {
    name: '步骤教程',
    theme: 'minimal',
    category: '知识',
    title: '一篇文章，从提纲到定稿',
    body: `<aside data-callout="summary">这份写作练习只需要一张纸。先写给一位具体的读者，再把复杂的事讲简单。</aside><h2>01　先写出问题</h2><p>在纸上写下你最想回答的一个问题。尽量具体，小到能用一段话解释清楚。</p><h2>02　找一个真实的例子</h2><ul><li><p>事情发生在哪里？</p></li><li><p>当时遇到了什么困难？</p></li><li><p>哪一步改变了结果？</p></li></ul><h2>03　读给自己听</h2><aside data-callout="tip">遇到需要换两次气才能读完的句子，可以试着从中间断开。</aside>`,
  },
  {
    name: '灵感清单',
    theme: 'mint',
    category: '生活',
    title: '周末，做五件小事',
    body: `<p>空出半天时间，试试平时一直想做、却没能排上日程的事。</p><h2>上午 · 出去走走</h2><ul><li><p>买一束当季鲜花。</p></li><li><p>走一条没有走过的街。</p></li><li><p>和邻居打个招呼。</p></li></ul><h2>午后 · 回到书桌</h2><ul><li><p>给一个老朋友写封信。</p></li><li><p>把相册里的照片打印两张。</p></li></ul><aside data-callout="quote">你想把哪件小事加到清单里？</aside>`,
  },
  {
    name: '项目复盘',
    theme: 'navy',
    category: '工作',
    title: '产品周报 · 第 12 期',
    body: `<aside data-callout="summary">本周关注｜缩短首次使用路径，优化信息查找体验。</aside><h2>一、本周进展</h2><p>完成第一轮体验访谈，根据反馈调整了工作台导航和常用操作的位置。</p><table><tbody><tr><th>事项</th><th>进度</th></tr><tr><td>用户访谈</td><td>已完成</td></tr><tr><td>新版导航</td><td>验证中</td></tr></tbody></table><h2>二、下周计划</h2><ol><li><p>收集内测反馈并逐项跟进。</p></li><li><p>完善帮助文档和示例文件。</p></li></ol>`,
  },
  {
    name: '活动邀请',
    theme: 'apricot',
    category: '活动',
    title: '来参加一场湖畔读书会',
    body: `<p>欢迎带上一本最近舍不得合上的书，和我们坐在湖边，交换一个喜欢的段落。</p><img src="./images/lake.jpg" alt="远山与湖水"><h2>相聚时间</h2><aside data-callout="card">周六下午 2 点至 4 点<br>湖畔书店 · 北侧露台</aside><h2>当天安排</h2><p><strong>14:00</strong>　签到与自由阅读</p><p><strong>14:30</strong>　分享书中片段</p><p><strong>15:30</strong>　交换书签与合影</p><aside data-callout="note">请自带水杯和喜欢的书。若遇下雨，活动移至室内。</aside>`,
  },
  {
    name: '摄影图集',
    theme: 'minimal',
    image: 'ridge',
    category: '摄影',
    title: '山色之间',
    body: `<p>三张照片，记录同一段山路上的明暗与远近。</p><img src="./images/ridge.jpg" alt="云雾山脊"><aside data-callout="caption">01　天光穿过云层</aside>${gallery(2, ['lake', 'mist'])}<aside data-callout="caption">02　停泊　　　　03　雾起</aside><hr><p>拍摄手记｜风从湖的那边吹来，岸上的人都安静下来。</p>`,
  },
  {
    name: '深度观察',
    theme: 'paper',
    category: '专栏',
    title: '城市里的第二间客厅',
    body: `<aside data-callout="summary">街角的小店里，常客和陌生人怎样分享同一个下午？</aside><h2>一张靠窗的长桌</h2><p>每天下午三点，有人在这里看报，也有人摊开电脑。店主每天换一瓶新鲜的花，放在长桌中央。</p><blockquote><p>「我第一次来这里，只是为了躲一场雨。」</p></blockquote><h2>常客之间</h2><p>一开始大家互相点头，后来有人帮忙照看座位。再后来，桌子上多出了一盒可以随手取用的铅笔。</p><aside data-callout="end">城市观察 · 第一期</aside>`,
  },
]
export type ArticleTemplate = (typeof templates)[number]
export const contentOf = (item: ArticleTemplate) =>
  '<h1>' + item.title + '</h1>' + item.body.replace(/>\s+</g, '><')

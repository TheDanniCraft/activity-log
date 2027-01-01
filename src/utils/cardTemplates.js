// The built-in drawings. They use the same format as a custom SVG_TEMPLATE.
export const WIDE_TEMPLATE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 160" role="img">
<title>{title}</title>
{styles}
<g class="tilt">
<rect class="card" x="16" y="18" width="808" height="{height-36}" rx="{radius}"/>
<text class="title" x="42" y="62">{title}</text>
<!--ROW y=82 height=46-->
<path class="rule" d="M42 82H798"/>
<text class="event" x="42" y="111">{event:46}</text>
<text class="repo" x="798" y="111" text-anchor="end">{repo:38}</text>
<!--/ROW-->
</g>
</svg>
`;

export const PHONE_TEMPLATE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 340 160" role="img">
<title>{title}</title>
{styles}
<g class="tilt">
<rect class="card" x="8" y="10" width="324" height="{height-20}" rx="{radius}"/>
<text class="title" x="26" y="48">{title}</text>
<!--ROW y=66 height=62-->
<path class="rule" d="M26 66H314"/>
<text class="event" x="26" y="92">{event:32}</text>
<text class="repo" x="26" y="114">{repo:36}</text>
<!--/ROW-->
</g>
</svg>
`;

# Sổ tay chứng chỉ Cloud

Site tĩnh ôn thi chứng chỉ Cloud. Mỗi chứng chỉ có một trang riêng, và một landing page dẫn tới từng trang.
Kiến trúc và giao diện tái tạo từ https://aws.trongle.tech/. Toàn bộ HTML/CSS/JS được viết lại.

## Chạy

```bash
node build.mjs                         # tạo dist/
python3 -m http.server -d dist 8000    # mở http://localhost:8000
```

ES module không chạy qua `file://`, nên cần một static server.

## Deploy

Mỗi lần push lên `main`, workflow [.github/workflows/deploy.yml](.github/workflows/deploy.yml) chạy `node build.mjs` rồi deploy `dist/` lên GitHub Pages.
Chỉ cần bật một lần: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
Mọi đường dẫn trong site đều tương đối, nên site chạy được cả dưới đường dẫn con như `/Cloud-tech/`.

## URL

| URL | Trang |
|---|---|
| `/` | Landing: danh sách provider và chứng chỉ |
| `/aws/saa/` | AWS Solutions Architect – Associate (SAA-C03) |
| `/aws/sap/` | AWS Solutions Architect – Professional (SAP-C03) |
| `/aws/dop/` | AWS DevOps Engineer – Professional (DOP-C02) |
| `/aws/scs/` | AWS Security – Specialty (SCS-C03) |
| `/aws/ans/` | AWS Advanced Networking – Specialty (ANS-C01) |
| `/gcp/ace/` | Google Cloud Associate Cloud Engineer |
| `/gcp/pca/` | Google Cloud Professional Cloud Architect |
| `/gcp/pcdoe/` | Google Cloud Professional Cloud DevOps Engineer |
| `/gcp/pcse/` | Google Cloud Professional Cloud Security Engineer |
| `/gcp/pcne/` | Google Cloud Professional Cloud Network Engineer |
| `/azure/az104/` | Microsoft Azure Administrator (AZ-104) |
| `/azure/az305/` | Azure Solutions Architect Expert (AZ-305) |
| `/azure/az400/` | DevOps Engineer Expert (AZ-400) |
| `/azure/sc500/` | Cloud and AI Security Engineer (SC-500, thay AZ-500) |
| `/azure/az700/` | Azure Network Engineer (AZ-700) |
| `/<provider>/<cert>/#/<hash>` | Một nhóm dịch vụ trong chứng chỉ |

Slug (`saa`, `dop`…) cố định, nên URL không đổi khi AWS ra mã đề mới. Chỉ cần sửa `code` trong `cert.json`.
Link cũ dạng `/#/iam` tự chuyển sang `/aws/saa/#/iam`.

## Cấu trúc nội dung

```
content/
  site.json                    # provider, thứ tự chứng chỉ trên landing
  <provider>/<cert>/
    cert.json                  # mã đề, cấp độ, domain đề thi, danh sách nhóm dịch vụ
    sections/<hash>.html       # nội dung từng nhóm. Chưa có file thì hiện "Chưa có nội dung"
src/
  landing.html, cert.html      # template
  styles.css, js/*.mjs         # giao diện, routing, mục lục, tìm kiếm
public/icons/                  # AWS Architecture Icons
build.mjs                      # sinh dist/ (không dependency)
```

### Thêm chứng chỉ mới (ví dụ GCP)

1. Thêm slug vào `certs` của provider trong `content/site.json`, ví dụ `"certs": ["ace"]`.
2. Tạo `content/gcp/ace/cert.json`:

```json
{
  "code": "ACE",
  "name": "Associate Cloud Engineer",
  "level": "Associate",
  "heading": "Sổ tay Google Cloud Associate Cloud Engineer",
  "guide": "https://…",
  "domains": [{ "id": "setup", "label": "Setting up a cloud solution environment", "weight": 20 }],
  "sections": [{ "hash": "iam", "name": "IAM", "domain": "setup", "desc": "…" }]
}
```

- `weight` không bắt buộc. Có thì trang hiện bảng trọng số đề thi. Ghi một số (`17.5`) hoặc một khoảng `[20, 25]` như exam guide của Microsoft.
- `icon` không bắt buộc. Không có thì hiện ô chữ viết tắt.
- `level`: Foundational, Associate, Professional, Specialty hoặc Expert.
- `notice` không bắt buộc. Dùng khi kỳ thi sắp ngừng hoặc đổi phiên bản, để hiện banner trên trang và nhãn trên landing:
  `"notice": { "badge": "Sắp ngừng", "text": "…", "url": "https://…" }`

3. Viết nội dung vào `content/gcp/ace/sections/<hash>.html` rồi chạy `node build.mjs`.

### Viết nội dung

```html
<details class="topic">
  <summary><span class="t-title">Tên chủ đề</span></summary>
  <div class="body">
    <h3>Mục con (hiện trong mục lục)</h3>
    <p>…</p>
    <div class="table-wrap"><table>…</table></div>
    <div class="flow"><div class="node">A</div><div class="arrow">↓</div><div class="node">B</div></div>
    <div class="flow flow-h">…</div>   <!-- sơ đồ ngang -->
    <pre><code>…</code></pre>
  </div>
</details>
<aside class="exam-tips"><h3>Tóm tắt</h3><ul><li>…</li></ul></aside>
```

## Bản quyền

- Nội dung SAA-C03 trong `content/aws/saa/` được trích nguyên văn từ
  [AWS SAA-C03 Notebook](https://github.com/Dattrong0512/aws-saa-c03-notebook) của tác giả Dattrong0512.
  Repo gốc **không có license**. Phải có sự cho phép của tác giả trước khi public hoặc deploy. Trang SAA có chân trang ghi nguồn.
- Danh sách domain và trọng số lấy từ exam guide / study guide chính thức của AWS, Google Cloud và Microsoft. Có link trên từng trang.
- Icon thuộc bộ [AWS Architecture Icons](https://aws.amazon.com/architecture/icons/), dùng theo điều khoản của AWS.

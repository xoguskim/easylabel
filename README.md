# EasyLabel

Marklife P15 감열 라벨프린터용 일괄 인쇄 웹앱 (Chrome/Edge, Web Bluetooth).

- 사용: https://xoguskim.github.io/easylabel/ → 주소창의 "앱 설치" 아이콘으로 설치
- 개발: `cd app && npm install && npm run dev`
- 문서: [docs/SPEC.md](docs/SPEC.md)

프린터 통신은 [tomLadder/thermoprint](https://github.com/tomLadder/thermoprint) (MIT License, © tomLadder)를 `app/vendor/thermoprint`에 포함해 사용한다.

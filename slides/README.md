# Slides

English | [日本語](README.ja.md)

This guide has two slide decks, each in English and Japanese. A deck is a single HTML file with its fonts, images, scripts and license texts inside, so it opens without a network connection. The links to sources open the linked sites.

## Decks

| Deck | For | Slides | English | Japanese |
|---|---|---|---|---|
| Getting started with MXC | People new to MXC | 18 | [presentation.html](intro/en/presentation.html), about 4 MB | [presentation.html](intro/ja/presentation.html), about 18 MB |
| MXC hands-on workshop | Workshop facilitators and participants | 25 | [presentation.html](workshop/en/presentation.html), about 8 MB | [presentation.html](workshop/ja/presentation.html), about 22 MB |

- **Getting started with MXC** introduces MXC to people who have never used it: the problem it solves, how a policy narrows what a command can reach, denial by default, the backends on each OS, Learning Mode, what MXC does not do, its status, and what to read next. It follows the first documents of this guide, starting with [01 What is MXC?](../docs/en/01-what-is-mxc.md).
- **MXC hands-on workshop** is for running the [hands-on labs](../workshops/README.md) as a workshop: the formats, the 21 labs, the ground rules, the preparation, a section for each level from L100 to L400, and the wrap-up. Its speaker notes point to the sections of the [facilitator guide](../workshops/facilitator-guide.en.md).

Both decks are based on MXC v1.3.0, released on 2026-12-19. Every number and date on the slides and in the notes comes from this guide or from the verification record of a lab, and each slide lists its sources. The Japanese decks are larger because they embed a Japanese font.

## Opening a deck

GitHub shows an HTML file as source code, so download the deck first: open its file on GitHub and select **Download raw file**, or clone this repository. Then open `presentation.html` in a web browser. The decks were checked in Microsoft Edge in headless mode: at widths from 320 to 1920 pixels, in light and dark mode, without JavaScript, and printed to PDF.

In a window at least 1344 pixels wide, each slide shows its whole figure. In a narrower window, the slides are laid out from top to bottom, and each figure keeps a size at which its text stays readable, so a figure can be wider than the window, as it always is on a phone held upright. To see the rest of a figure, scroll it sideways: swipe it, or select it with a click or with Tab, then press the left and right arrow keys.

## Presenting

| To | Do this |
|---|---|
| Show only the slides | Select **Full screen**. To return, press Esc or select **Exit full screen** |
| Move between slides | Press the arrow keys, Page Up or Page Down, or select **Previous** or **Next**. In full screen, Space also moves to the next slide |
| Show the controls in full screen | Move the pointer to the top of the screen, or press Tab |
| Read the speaker notes | Select **Notes** |
| See every slide, or every source | Select **Slide overview**, or **Sources and shared data** |
| Hand out the slides | In the normal view, select **Print**, then save as PDF. Each slide prints on its own page, followed by the figure captions and credits, and the list of sources |

The speaker notes are part of the HTML file, so anyone who has the file can read them.

## Changing the decks

The decks are built from the files in [source/](source/README.md). Do not edit a `presentation.html` file by hand: change its sources and build it again.

## Licenses and trademarks

These decks are part of a community guide, not an official Microsoft or GitHub publication. They use GitHub's brand design, including the GitHub logo. The logo is a trademark of GitHub and is not covered by this repository's MIT License. The HTML files embed the Mona Sans font, the Noto Sans JP font in the Japanese decks (both under the SIL Open Font License 1.1), and icons from Octicons (MIT License). Their license texts are inside each HTML file.

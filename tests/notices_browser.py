"""Real archived event, isolated practice workspace, real UI and public readback. Zero sends."""
import sys
from playwright.sync_api import sync_playwright, expect

def run(base):
    with sync_playwright() as p:
        browser=p.chromium.launch()
        page=browser.new_page()
        page.goto(base)
        page.get_by_role('button',name='Prepare correction',exact=True).click()
        page.get_by_role('button',name='Approve and publish',exact=True).click()
        guide=page.get_by_role('link',name='Open arrival guide')
        expect(guide).to_be_visible(timeout=35000)
        url=guide.get_attribute('href')
        guest=browser.new_page(viewport={'width':390,'height':844})
        from urllib.parse import urljoin
        guest.goto(urljoin(base,url))
        board=guest.get_by_role('region',name='On-site directions')
        expect(board).to_contain_text('hasn’t published a hall')
        page.goto(base+'/#assistant')
        question=page.get_by_role('textbox',name='Ask the event assistant')
        question.fill('Announce: Ask the event organizer to confirm your hall on arrival.')
        page.get_by_role('button',name='Send question').click()
        page.get_by_label('Activity',exact=True).fill('Arrival')
        expect(page.get_by_label('What should attendees do?')).to_have_value('Ask the event organizer to confirm your hall on arrival.')
        page.get_by_role('button',name='Preview announcement').click()
        page.get_by_role('button',name='Publish to attendee guide').click()
        expect(page.get_by_text('Published to the attendee guide.',exact=True)).to_be_visible(timeout=35000)
        guest.get_by_role('button',name='Refresh guide').click()
        expect(board).to_contain_text('Ask the event organizer to confirm your hall on arrival.')
        expect(board).to_contain_text('Hall not confirmed')
        question.fill('Which hall should I go to?')
        page.get_by_role('button',name='Send question').click()
        expect(page.get_by_role('article',name='Assistant answer').last).to_contain_text('Ask the event organizer to confirm your hall on arrival.')
        expect(page.get_by_role('button',name='Send to 0 recipients')).to_be_disabled()
        page.goto(base+'/#agent-directory')
        page.get_by_text('Architecture map · all 24 agents').click()
        img=page.locator('.role-map img')
        expect(img).to_be_visible()
        assert img.evaluate('(el)=>el.decode().then(()=>el.naturalWidth>0)')
        assert guest.evaluate('document.documentElement.scrollWidth<=innerWidth')
        print('PASS organizer chat draft, preview, approved public board, unconfirmed room, mobile, send gate and architecture map')
        browser.close()

if __name__=='__main__':
    run(sys.argv[1].rstrip('/'))
